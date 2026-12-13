-- Séances enchaînées (décision Hugo 2026-12-13, canvas « Séances enchaînées »).
--
-- Le coach relie 2 ou 3 séances d'un même jour, dans un ordre donné : une
-- séance de pliométrie en échauffement d'une course, du gainage juste après…
-- Les séances restent des séances normales (saisie, charge, montre, lien avec
-- une activité) : l'enchaînement ne dit que l'ordre, l'échauffement et une
-- récup éventuelle entre deux séances.
--
-- Une séance est désignée par une clé qui survit aux déplacements :
--   - muscu : { "kind": "workout", "sessionId": <id de la séance du programme> }
--     sur le jour de l'enchaînement (clé unique de workout_logs : athlète +
--     séance + date). Une occurrence récurrente encore projetée (sans ligne)
--     peut donc être liée ; le déplacement par le coach, qui recrée la ligne,
--     ne casse rien.
--   - énergie : { "kind": "energy", "assignmentId": <energy_session_assignments.id> }
--     (le déplacement garde l'id).
-- Champs communs : "warmup" (bool, premier élément seulement), "restBeforeMin"
-- (0 à 120, éléments 2 et 3 seulement).
--
-- Une séance qui n'est plus sur le jour de l'enchaînement est ignorée à la
-- lecture (côté client) : un lien orphelin ne casse jamais l'affichage.
--
-- Écritures UNIQUEMENT par RPC :
--   set_session_chain        coach (référent, co-coach, ou coach qui s'entraîne pour lui-même)
--   delete_session_chain     coach
--   detach_from_session_chain coach ou athlète (déplacer une séance seule)
--   move_session_chain       coach ou athlète (déplacer l'enchaînement entier)
--
-- Client de prod (main) : ne lit ni n'écrit cette table. Migration additive.

CREATE TABLE IF NOT EXISTS public.session_chains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day date NOT NULL,
  items jsonb NOT NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_chains_items_len CHECK (
    jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 2 AND 3
  )
);

CREATE INDEX IF NOT EXISTS session_chains_athlete_day_idx ON public.session_chains (athlete_id, day);
CREATE INDEX IF NOT EXISTS session_chains_created_by_fk_idx ON public.session_chains (created_by);

ALTER TABLE public.session_chains ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS session_chains_select ON public.session_chains;
CREATE POLICY session_chains_select ON public.session_chains FOR SELECT TO authenticated USING (
  athlete_id = (SELECT auth.uid())
  OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id))
);

DROP POLICY IF EXISTS staff_session_chains_read ON public.session_chains;
CREATE POLICY staff_session_chains_read ON public.session_chains FOR SELECT TO authenticated USING (
  (SELECT public.i_am_staff()) AND public.staff_can(athlete_id, 'seances', 'read')
);

REVOKE ALL ON public.session_chains FROM anon;
GRANT SELECT ON public.session_chains TO authenticated;

-- ── Aides internes ───────────────────────────────────────────────────────────

-- Clé texte d'un élément : « workout:<sessionId> » ou « energy:<assignmentId> ».
CREATE OR REPLACE FUNCTION public.session_chain_item_key(p_item jsonb)
RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_item->>'kind'
    WHEN 'workout' THEN 'workout:' || (p_item->>'sessionId')
    WHEN 'energy' THEN 'energy:' || (p_item->>'assignmentId')
  END;
$$;

-- Coach de l'athlète (référent ou co-coach), ou coach qui s'entraîne et lie ses propres séances.
CREATE OR REPLACE FUNCTION public.session_chain_can_plan(p_athlete_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND public.i_am_coach()
     AND (public.is_coach_of(p_athlete_id) OR p_athlete_id = auth.uid());
$$;

-- Retire des enchaînements du jour les éléments listés ; un enchaînement
-- réduit à moins de 2 séances disparaît.
CREATE OR REPLACE FUNCTION public.session_chain_release(
  p_athlete_id uuid, p_day date, p_keys text[], p_except uuid
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  v_left jsonb;
BEGIN
  FOR r IN
    SELECT id, items FROM public.session_chains
     WHERE athlete_id = p_athlete_id AND day = p_day
       AND (p_except IS NULL OR id <> p_except)
     FOR UPDATE
  LOOP
    SELECT coalesce(jsonb_agg(e ORDER BY o), '[]'::jsonb) INTO v_left
      FROM jsonb_array_elements(r.items) WITH ORDINALITY AS t(e, o)
     WHERE NOT (public.session_chain_item_key(e) = ANY (p_keys));
    IF jsonb_array_length(v_left) = jsonb_array_length(r.items) THEN
      CONTINUE;
    ELSIF jsonb_array_length(v_left) < 2 THEN
      DELETE FROM public.session_chains WHERE id = r.id;
    ELSE
      UPDATE public.session_chains
         SET items = public.session_chain_normalize(v_left), updated_at = now()
       WHERE id = r.id;
    END IF;
  END LOOP;
END;
$$;

-- Échauffement seulement sur le premier élément, récup seulement à partir du second.
CREATE OR REPLACE FUNCTION public.session_chain_normalize(p_items jsonb)
RETURNS jsonb
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(
    CASE WHEN o = 1 THEN (e - 'restBeforeMin')
         ELSE jsonb_set(e, '{warmup}', 'false'::jsonb) END
    ORDER BY o), '[]'::jsonb)
  FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(e, o);
$$;

-- ── RPC ──────────────────────────────────────────────────────────────────────

-- Crée (p_chain_id NULL) ou remplace un enchaînement. Les séances citées sont
-- retirées de tout autre enchaînement du même jour.
CREATE OR REPLACE FUNCTION public.set_session_chain(
  p_athlete_id uuid, p_day date, p_items jsonb, p_chain_id uuid DEFAULT NULL
)
RETURNS public.session_chains
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.session_chains;
  v_items jsonb := '[]'::jsonb;
  v_keys text[] := '{}';
  e jsonb;
  v_key text;
  v_rest int;
BEGIN
  IF NOT public.session_chain_can_plan(p_athlete_id) THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_day IS NULL THEN RAISE EXCEPTION 'day required' USING ERRCODE = '22023'; END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) NOT BETWEEN 2 AND 3 THEN
    RAISE EXCEPTION 'a chain links 2 or 3 sessions' USING ERRCODE = '22023';
  END IF;

  FOR e IN SELECT x FROM jsonb_array_elements(p_items) AS t(x) LOOP
    IF e->>'kind' = 'workout' THEN
      IF coalesce(btrim(e->>'sessionId'), '') = '' THEN
        RAISE EXCEPTION 'sessionId required' USING ERRCODE = '22023';
      END IF;
    ELSIF e->>'kind' = 'energy' THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.energy_session_assignments a
         WHERE a.id = (e->>'assignmentId')::uuid
           AND a.athlete_id = p_athlete_id AND a.scheduled_date = p_day
      ) THEN
        RAISE EXCEPTION 'energy session not on this day' USING ERRCODE = '22023';
      END IF;
    ELSE
      RAISE EXCEPTION 'unknown kind' USING ERRCODE = '22023';
    END IF;
    v_key := public.session_chain_item_key(e);
    IF v_key = ANY (v_keys) THEN
      RAISE EXCEPTION 'same session twice' USING ERRCODE = '22023';
    END IF;
    v_keys := v_keys || v_key;
    v_rest := CASE WHEN jsonb_typeof(e->'restBeforeMin') = 'number' THEN (e->>'restBeforeMin')::int END;
    IF v_rest IS NOT NULL AND (v_rest < 0 OR v_rest > 120) THEN
      RAISE EXCEPTION 'rest out of range' USING ERRCODE = '22023';
    END IF;
    v_items := v_items || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'kind', e->>'kind',
      'sessionId', CASE WHEN e->>'kind' = 'workout' THEN btrim(e->>'sessionId') END,
      'assignmentId', CASE WHEN e->>'kind' = 'energy' THEN e->>'assignmentId' END,
      'warmup', coalesce((e->>'warmup')::boolean, false),
      'restBeforeMin', v_rest
    )));
  END LOOP;
  v_items := public.session_chain_normalize(v_items);

  IF p_chain_id IS NOT NULL THEN
    SELECT * INTO v_row FROM public.session_chains WHERE id = p_chain_id FOR UPDATE;
    IF NOT FOUND OR v_row.athlete_id <> p_athlete_id THEN
      RAISE EXCEPTION 'chain not found' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  PERFORM public.session_chain_release(p_athlete_id, p_day, v_keys, p_chain_id);

  IF p_chain_id IS NULL THEN
    INSERT INTO public.session_chains (athlete_id, day, items, created_by)
    VALUES (p_athlete_id, p_day, v_items, v_uid)
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.session_chains
       SET day = p_day, items = v_items, updated_at = now()
     WHERE id = p_chain_id
    RETURNING * INTO v_row;
  END IF;
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_session_chain(p_chain_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_athlete uuid;
BEGIN
  SELECT athlete_id INTO v_athlete FROM public.session_chains WHERE id = p_chain_id;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT public.session_chain_can_plan(v_athlete) THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.session_chains WHERE id = p_chain_id;
END;
$$;

-- Sort une séance de son enchaînement (déplacée seule). p_key : « workout:<id> » ou « energy:<id> ».
CREATE OR REPLACE FUNCTION public.detach_from_session_chain(p_chain_id uuid, p_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.session_chains;
BEGIN
  SELECT * INTO v_row FROM public.session_chains WHERE id = p_chain_id;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT (v_row.athlete_id = auth.uid() OR public.session_chain_can_plan(v_row.athlete_id)) THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  PERFORM public.session_chain_release(v_row.athlete_id, v_row.day, ARRAY[p_key], NULL);
END;
$$;

-- Déplace l'enchaînement entier (les séances sont déplacées par leurs propres écritures).
CREATE OR REPLACE FUNCTION public.move_session_chain(p_chain_id uuid, p_day date)
RETURNS public.session_chains
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.session_chains;
  v_keys text[];
BEGIN
  SELECT * INTO v_row FROM public.session_chains WHERE id = p_chain_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'chain not found' USING ERRCODE = 'P0002'; END IF;
  IF NOT (v_row.athlete_id = auth.uid() OR public.session_chain_can_plan(v_row.athlete_id)) THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_day IS NULL THEN RAISE EXCEPTION 'day required' USING ERRCODE = '22023'; END IF;
  IF p_day = v_row.day THEN RETURN v_row; END IF;
  SELECT array_agg(public.session_chain_item_key(e)) INTO v_keys FROM jsonb_array_elements(v_row.items) AS t(e);
  PERFORM public.session_chain_release(v_row.athlete_id, p_day, v_keys, p_chain_id);
  UPDATE public.session_chains SET day = p_day, updated_at = now() WHERE id = p_chain_id RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.session_chain_item_key(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.session_chain_can_plan(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.session_chain_release(uuid, date, text[], uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.session_chain_normalize(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_session_chain(uuid, date, jsonb, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_session_chain(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.detach_from_session_chain(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.move_session_chain(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_session_chain(uuid, date, jsonb, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_session_chain(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.detach_from_session_chain(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.move_session_chain(uuid, date) TO authenticated;
