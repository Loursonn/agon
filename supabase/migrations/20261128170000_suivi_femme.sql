-- =============================================================================
-- Suivi de la femme (décisions d'Hugo du 2026-11-28, docs/SUIVI_FEMME.md)
--
-- Le coach active le suivi pour une athlète. Une fois activé :
--   * le wellness du matin gagne 2 questions (règles, symptômes du cycle) ;
--   * l'athlète remplit un bilan d'entrée court (minimum utile, hors champ HDS :
--     ni type de contraception, ni grossesses, ni accouchement) ;
--   * le coach voit des alertes « à orienter » et les marque « C'est fait ».
--
-- Accès : l'athlète et son coach (référent ou co-coach). Ni staff, ni IA, ni
-- admin. Toutes les écritures passent par des RPC SECURITY DEFINER.
-- Couvert par l'accord socle `health_data` (texte élargi, CORE_CONSENT_SINCE).
--
-- Additif : aucune table existante n'est modifiée ; compatible avec `main`.
--
-- Rollback :
--   DROP FUNCTION IF EXISTS public.set_female_tracking(uuid, boolean),
--     public.cycle_set_day(uuid, date, smallint, smallint, text[]),
--     public.female_intake_save(uuid, jsonb),
--     public.female_alert_ack(uuid, text, text);
--   DROP TABLE IF EXISTS public.female_alert_acks, public.female_intakes,
--     public.cycle_days, public.female_tracking;
-- =============================================================================

-- ── 1. Tables ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.female_tracking (
  athlete_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  enabled    boolean NOT NULL DEFAULT false,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.female_tracking IS
  'Suivi de la femme activé par le coach (une ligne par athlète). Écriture : set_female_tracking.';

CREATE TABLE IF NOT EXISTS public.cycle_days (
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day        date NOT NULL,
  -- 0 non, 1 traces, 2 léger, 3 moyen, 4 abondant ; NULL = pas répondu.
  bleeding   smallint CHECK (bleeding BETWEEN 0 AND 4),
  -- Symptômes du cycle : 1 très gênants → 5 aucun (même sens que le wellness).
  symptoms   smallint CHECK (symptoms BETWEEN 1 AND 5),
  tags       text[] NOT NULL DEFAULT '{}'
    CHECK (tags <@ ARRAY['cramps','bloating','back','breasts','headache','digestion','mood','leak']::text[]),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (athlete_id, day),
  CHECK (bleeding IS NOT NULL OR symptoms IS NOT NULL OR cardinality(tags) > 0)
);
COMMENT ON TABLE public.cycle_days IS
  'Questions du cycle du wellness du matin, une ligne par athlète et par jour. Écriture : cycle_set_day.';

CREATE TABLE IF NOT EXISTS public.female_intakes (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at         timestamptz NOT NULL DEFAULT now(),
  -- Contraception hormonale (pilule, implant, stérilet hormonal…) : oui/non, jamais le type.
  hormonal           boolean NOT NULL,
  regularity         text NOT NULL CHECK (regularity IN ('regular','irregular','none')),
  last_period_start  date,
  usual_cycle_days   smallint CHECK (usual_cycle_days BETWEEN 15 AND 90),
  -- Signes à montrer à un médecin (déclarés par l'athlète, oui/non).
  painful_periods    boolean NOT NULL DEFAULT false,
  heavy_bleeding     boolean NOT NULL DEFAULT false,
  intermenstrual     boolean NOT NULL DEFAULT false,
  urinary_leaks      text NOT NULL DEFAULT 'never' CHECK (urinary_leaks IN ('never','sometimes','often')),
  pelvic_heaviness   boolean NOT NULL DEFAULT false
);
COMMENT ON TABLE public.female_intakes IS
  'Bilan d''entrée du suivi de la femme ; une ligne par mise à jour, la plus récente fait foi. Minimum utile, hors HDS (décision 2026-11-13).';
CREATE INDEX IF NOT EXISTS female_intakes_athlete_idx ON public.female_intakes (athlete_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.female_alert_acks (
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  alert_key  text NOT NULL CHECK (alert_key ~ '^[a-z_]{1,40}$'),
  ref        text NOT NULL CHECK (char_length(ref) BETWEEN 1 AND 60),
  acked_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  acked_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (athlete_id, alert_key, ref)
);
COMMENT ON TABLE public.female_alert_acks IS
  'Alertes « à orienter » marquées « C''est fait » par le coach. Écriture : female_alert_ack.';

-- ── 2. RLS : l'athlète et son coach lisent, personne n'écrit en direct ─────────

ALTER TABLE public.female_tracking   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cycle_days        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.female_intakes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.female_alert_acks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.female_tracking, public.cycle_days, public.female_intakes, public.female_alert_acks FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.female_tracking, public.cycle_days, public.female_intakes, public.female_alert_acks FROM authenticated;
GRANT SELECT ON public.female_tracking, public.cycle_days, public.female_intakes, public.female_alert_acks TO authenticated;

DROP POLICY IF EXISTS female_tracking_select ON public.female_tracking;
CREATE POLICY female_tracking_select ON public.female_tracking FOR SELECT TO authenticated
  USING (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));

DROP POLICY IF EXISTS cycle_days_select ON public.cycle_days;
CREATE POLICY cycle_days_select ON public.cycle_days FOR SELECT TO authenticated
  USING (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));

DROP POLICY IF EXISTS female_intakes_select ON public.female_intakes;
CREATE POLICY female_intakes_select ON public.female_intakes FOR SELECT TO authenticated
  USING (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));

-- Les « C'est fait » sont une note de travail du coach : l'athlète ne les lit pas.
DROP POLICY IF EXISTS female_alert_acks_select ON public.female_alert_acks;
CREATE POLICY female_alert_acks_select ON public.female_alert_acks FOR SELECT TO authenticated
  USING ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id));

-- ── 3. RPC ────────────────────────────────────────────────────────────────────

-- Le coach (référent ou co-coach) active ou coupe le suivi. Les données déjà
-- saisies restent (l'athlète peut les retrouver ; effacement avec le compte).
CREATE OR REPLACE FUNCTION public.set_female_tracking(p_athlete uuid, p_enabled boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_coach_of(p_athlete) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.female_tracking AS t (athlete_id, enabled, changed_by, changed_at)
  VALUES (p_athlete, COALESCE(p_enabled, false), auth.uid(), now())
  ON CONFLICT (athlete_id) DO UPDATE
    SET enabled = EXCLUDED.enabled, changed_by = EXCLUDED.changed_by, changed_at = EXCLUDED.changed_at;
  RETURN COALESCE(p_enabled, false);
END;
$$;

-- L'athlète enregistre ses réponses du jour (rejouable : même jour = même
-- résultat, file hors ligne). Tout vide = la ligne est effacée.
CREATE OR REPLACE FUNCTION public.cycle_set_day(
  p_athlete uuid, p_day date, p_bleeding smallint, p_symptoms smallint, p_tags text[]
)
RETURNS public.cycle_days
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tags text[] := COALESCE((SELECT array_agg(DISTINCT t ORDER BY t) FROM unnest(COALESCE(p_tags, '{}')) t), '{}');
  v_row  public.cycle_days;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_athlete THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_day IS NULL OR p_day > CURRENT_DATE + 1 OR p_day < CURRENT_DATE - 30 THEN
    RAISE EXCEPTION 'Jour invalide' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.female_tracking WHERE athlete_id = p_athlete AND enabled) THEN
    RAISE EXCEPTION 'Suivi non activé' USING ERRCODE = '42501';
  END IF;
  IF p_bleeding IS NULL AND p_symptoms IS NULL AND cardinality(v_tags) = 0 THEN
    DELETE FROM public.cycle_days WHERE athlete_id = p_athlete AND day = p_day;
    RETURN NULL;
  END IF;
  INSERT INTO public.cycle_days AS c (athlete_id, day, bleeding, symptoms, tags)
  VALUES (p_athlete, p_day, p_bleeding, p_symptoms, v_tags)
  ON CONFLICT (athlete_id, day) DO UPDATE
    SET bleeding = EXCLUDED.bleeding, symptoms = EXCLUDED.symptoms, tags = EXCLUDED.tags, updated_at = now()
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

-- L'athlète enregistre (ou met à jour) son bilan d'entrée : une nouvelle ligne.
CREATE OR REPLACE FUNCTION public.female_intake_save(p_athlete uuid, p_intake jsonb)
RETURNS public.female_intakes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.female_intakes;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_athlete THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.female_tracking WHERE athlete_id = p_athlete AND enabled) THEN
    RAISE EXCEPTION 'Suivi non activé' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_intake) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Bilan illisible' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.female_intakes (
    athlete_id, hormonal, regularity, last_period_start, usual_cycle_days,
    painful_periods, heavy_bleeding, intermenstrual, urinary_leaks, pelvic_heaviness
  ) VALUES (
    p_athlete,
    (p_intake->>'hormonal')::boolean,
    p_intake->>'regularity',
    NULLIF(p_intake->>'last_period_start', '')::date,
    NULLIF(p_intake->>'usual_cycle_days', '')::smallint,
    COALESCE((p_intake->>'painful_periods')::boolean, false),
    COALESCE((p_intake->>'heavy_bleeding')::boolean, false),
    COALESCE((p_intake->>'intermenstrual')::boolean, false),
    COALESCE(p_intake->>'urinary_leaks', 'never'),
    COALESCE((p_intake->>'pelvic_heaviness')::boolean, false)
  )
  RETURNING * INTO v_row;
  IF v_row.last_period_start IS NOT NULL AND (v_row.last_period_start > CURRENT_DATE OR v_row.last_period_start < CURRENT_DATE - 730) THEN
    RAISE EXCEPTION 'Date des dernières règles invalide' USING ERRCODE = '22023';
  END IF;
  RETURN v_row;
END;
$$;

-- Le coach marque une alerte « C'est fait » (rejouable).
CREATE OR REPLACE FUNCTION public.female_alert_ack(p_athlete uuid, p_key text, p_ref text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_coach_of(p_athlete) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.female_alert_acks (athlete_id, alert_key, ref, acked_by)
  VALUES (p_athlete, p_key, p_ref, auth.uid())
  ON CONFLICT (athlete_id, alert_key, ref) DO NOTHING;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_female_tracking(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cycle_set_day(uuid, date, smallint, smallint, text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.female_intake_save(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.female_alert_ack(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_female_tracking(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cycle_set_day(uuid, date, smallint, smallint, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.female_intake_save(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.female_alert_ack(uuid, text, text) TO authenticated;
