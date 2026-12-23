-- P45, étape 1 (22/12/2026) : un seul état par séance et une seule règle
-- d'assiduité. La règle elle-même est dans
-- supabase/functions/_shared/domain/sessionState.ts ; ici, ce que la base doit
-- savoir pour qu'elle puisse s'appliquer.
--   1. colonnes : qui annule et pourquoi, ancienne place d'un déplacement,
--      séance « en plus », validation sans clic, séries faites / prévues ;
--   2. reprise du passé (aucune séance supprimée) ;
--   3. journal des déplacements, annulations et retraits ;
--   4. un RPE noté sur une séance passée la valide ;
--   5. entretien de nuit : muscu et endurance, sans limite de 30 jours ;
--   6. « Début du coaching ».

-- ── 1. Colonnes ──────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.workout_sets_total(mods jsonb)
RETURNS integer
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = public
AS $fn$
  SELECT count(*)::int
  FROM jsonb_each(CASE WHEN jsonb_typeof(mods -> 'sessionSets') = 'object' THEN mods -> 'sessionSets' ELSE '{}'::jsonb END) AS ex(ex_id, ex_rows)
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(ex.ex_rows) = 'array' THEN ex.ex_rows ELSE '[]'::jsonb END
  ) AS s(item)
  WHERE jsonb_typeof(s.item) = 'object' AND ex.ex_id NOT LIKE 'ajout-%';
$fn$;

CREATE OR REPLACE FUNCTION public.workout_sets_done(mods jsonb)
RETURNS integer
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = public
AS $fn$
  SELECT count(*)::int
  FROM jsonb_each(CASE WHEN jsonb_typeof(mods -> 'sessionSets') = 'object' THEN mods -> 'sessionSets' ELSE '{}'::jsonb END) AS ex(ex_id, ex_rows)
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(ex.ex_rows) = 'array' THEN ex.ex_rows ELSE '[]'::jsonb END
  ) AS s(item)
  WHERE jsonb_typeof(s.item) = 'object' AND ex.ex_id NOT LIKE 'ajout-%'
    AND s.item ->> 'done' = 'true' AND COALESCE(s.item ->> 'skipped', 'false') <> 'true';
$fn$;

GRANT EXECUTE ON FUNCTION public.workout_sets_total(jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.workout_sets_done(jsonb) TO authenticated, service_role;

ALTER TABLE public.workout_logs
  ADD COLUMN IF NOT EXISTS validation_source text CHECK (validation_source IN ('rpe', 'auto')),
  ADD COLUMN IF NOT EXISTS cancel_kind       text CHECK (cancel_kind IN ('athlete', 'coach')),
  ADD COLUMN IF NOT EXISTS cancel_reason     text CHECK (cancel_reason IN ('maladie', 'douleur', 'blessure', 'imprevu', 'autre')),
  ADD COLUMN IF NOT EXISTS moved_to          date,
  ADD COLUMN IF NOT EXISTS added_by_athlete  boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sets_total        integer GENERATED ALWAYS AS (public.workout_sets_total(athlete_modifications)) STORED,
  ADD COLUMN IF NOT EXISTS sets_done         integer GENERATED ALWAYS AS (public.workout_sets_done(athlete_modifications)) STORED,
  ADD COLUMN IF NOT EXISTS has_entries       boolean GENERATED ALWAYS AS (public.workout_log_has_entries(athlete_modifications)) STORED;

ALTER TABLE public.energy_session_assignments
  ADD COLUMN IF NOT EXISTS validation_source       text CHECK (validation_source IN ('rpe', 'auto')),
  ADD COLUMN IF NOT EXISTS cancel_kind             text CHECK (cancel_kind IN ('athlete', 'coach')),
  ADD COLUMN IF NOT EXISTS cancel_reason           text CHECK (cancel_reason IN ('maladie', 'douleur', 'blessure', 'imprevu', 'autre')),
  ADD COLUMN IF NOT EXISTS moved_to                date,
  ADD COLUMN IF NOT EXISTS original_scheduled_date date;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS coaching_start_date date,
  ADD COLUMN IF NOT EXISTS activated_at        timestamptz;

COMMENT ON COLUMN public.profiles.coaching_start_date IS
  '« Début du coaching » choisi par le coach ; NULL = 1re séance prévue après l''activation du compte (coaching_start)';

-- ── 2. Reprise du passé (avant les déclencheurs : rien n'entre au journal) ───

-- Clôtures de nuit déjà faites : marquées à 18 h UTC, sans RPE.
UPDATE public.workout_logs
   SET validation_source = 'auto'
 WHERE status = 'completed' AND rpe_score IS NULL AND validation_source IS NULL
   AND completed_at = (scheduled_date + TIME '18:00') AT TIME ZONE 'UTC';

-- Séances démarrées hors programme par l'athlète.
UPDATE public.workout_logs
   SET added_by_athlete = true
 WHERE rescheduled_by_athlete AND original_scheduled_date = scheduled_date AND status <> 'skipped';

-- RPE noté sur une séance passée jamais validée : elle est validée.
UPDATE public.workout_logs
   SET status = 'completed', validation_source = 'rpe',
       completed_at = COALESCE(completed_at, (scheduled_date + TIME '18:00') AT TIME ZONE 'UTC')
 WHERE rpe_score IS NOT NULL AND status IN ('planned', 'in_progress', 'missed')
   AND scheduled_date < (now() AT TIME ZONE 'Europe/Paris')::date;

UPDATE public.energy_session_assignments
   SET status = 'completed', validation_source = 'rpe'
 WHERE rpe_score IS NOT NULL AND status IN ('planned', 'in_progress', 'missed')
   AND scheduled_date < (now() AT TIME ZONE 'Europe/Paris')::date;

-- Ancienne place d'une séance déplacée : la « jumelle » la plus proche de la
-- même séance, à 6 jours ou moins.
WITH twin AS (
  SELECT DISTINCT ON (s.id) s.id AS old_id, s.scheduled_date AS old_date, t.id AS new_id, t.scheduled_date AS new_date
    FROM public.workout_logs s
    JOIN public.workout_logs t
      ON t.athlete_id = s.athlete_id AND t.session_id = s.session_id AND t.id <> s.id
     AND t.status <> 'skipped' AND abs(t.scheduled_date - s.scheduled_date) <= 6
   WHERE s.status = 'skipped'
   ORDER BY s.id, abs(t.scheduled_date - s.scheduled_date), t.scheduled_date
), one AS (
  -- Une séance déplacée n'a qu'une ancienne place.
  SELECT DISTINCT ON (new_id) * FROM twin ORDER BY new_id, abs(new_date - old_date), old_date
), marked AS (
  UPDATE public.workout_logs w SET moved_to = one.new_date FROM one WHERE w.id = one.old_id
  RETURNING w.id
)
UPDATE public.workout_logs w
   SET original_scheduled_date = one.old_date
  FROM one
 WHERE w.id = one.new_id
   AND (w.original_scheduled_date IS NULL OR w.original_scheduled_date = w.scheduled_date);

-- ── 3. Journal des déplacements, annulations et retraits ─────────────────────

CREATE TABLE IF NOT EXISTS public.session_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('workout', 'energy')),
  -- Sans clé étrangère : la trace reste après la suppression de la séance.
  ref_id       uuid NOT NULL,
  session_name text,
  action       text NOT NULL CHECK (action IN ('moved', 'cancelled', 'removed', 'restored')),
  from_date    date,
  to_date      date,
  actor_id     uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role   text NOT NULL CHECK (actor_role IN ('athlete', 'coach')),
  reason       text CHECK (reason IN ('maladie', 'douleur', 'blessure', 'imprevu', 'autre')),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS session_events_athlete_idx ON public.session_events (athlete_id, created_at DESC);
CREATE INDEX IF NOT EXISTS session_events_ref_idx ON public.session_events (ref_id);
CREATE INDEX IF NOT EXISTS session_events_actor_idx ON public.session_events (actor_id);

ALTER TABLE public.session_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.session_events FROM anon, authenticated;
GRANT SELECT ON public.session_events TO authenticated;
GRANT ALL ON public.session_events TO service_role;

-- Lecture seule : seuls les déclencheurs écrivent.
DROP POLICY IF EXISTS session_events_select ON public.session_events;
CREATE POLICY session_events_select ON public.session_events FOR SELECT TO authenticated USING (
  athlete_id = (SELECT auth.uid())
  OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id))
  OR ((SELECT public.i_am_staff()) AND public.staff_can(athlete_id, CASE kind WHEN 'workout' THEN 'logs' ELSE 'seances' END, 'read'))
);

CREATE OR REPLACE FUNCTION public.tg_session_state_before()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_uid     uuid := auth.uid();
  v_athlete boolean;
BEGIN
  -- Un compte « athlete » n'agit que comme athlète ; un coach-athlète dit
  -- lui-même de quel écran il agit (cancel_kind), sinon c'est le coach.
  v_athlete := v_uid IS NOT NULL AND v_uid = NEW.athlete_id
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid AND role = 'athlete');

  IF TG_OP = 'INSERT' THEN
    IF TG_TABLE_NAME = 'workout_logs' THEN
      IF NEW.rescheduled_by_athlete AND v_uid = NEW.athlete_id AND NEW.status <> 'skipped' THEN
        NEW.added_by_athlete := true;
      END IF;
    END IF;
    IF NEW.status = 'skipped' AND NEW.moved_to IS NULL THEN
      NEW.cancel_kind := CASE WHEN v_athlete THEN 'athlete' ELSE COALESCE(NEW.cancel_kind, 'coach') END;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status = 'skipped' THEN
    IF OLD.status <> 'skipped' AND NEW.moved_to IS NULL THEN
      NEW.cancel_kind := CASE WHEN v_athlete THEN 'athlete' ELSE COALESCE(NEW.cancel_kind, 'coach') END;
    END IF;
  ELSIF OLD.status = 'skipped' THEN
    NEW.cancel_kind := NULL;
    NEW.cancel_reason := NULL;
    NEW.moved_to := NULL;
  END IF;

  IF OLD.status = 'completed' AND NEW.status <> 'completed' THEN
    NEW.validation_source := NULL;
  END IF;

  IF NEW.scheduled_date <> OLD.scheduled_date
     AND NEW.original_scheduled_date IS NOT DISTINCT FROM OLD.original_scheduled_date THEN
    NEW.original_scheduled_date := COALESCE(OLD.original_scheduled_date, OLD.scheduled_date);
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.tg_session_journal()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_uid    uuid := auth.uid();
  v_row    jsonb;
  v_name   text;
  v_action text;
  v_from   date;
  v_to     date;
  v_role   text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- Supprimer un compte efface ses séances : rien à tracer.
    IF OLD.status = 'skipped' OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = OLD.athlete_id) THEN
      RETURN NULL;
    END IF;
    v_row := to_jsonb(OLD);
    v_action := 'removed';
    v_from := OLD.scheduled_date;
  ELSE
    v_row := to_jsonb(NEW);
    IF NEW.status = 'skipped' AND (TG_OP = 'INSERT' OR OLD.status <> 'skipped') THEN
      v_from := NEW.scheduled_date;
      IF NEW.moved_to IS NOT NULL THEN
        v_action := 'moved';
        v_to := NEW.moved_to;
      ELSE
        v_action := CASE WHEN NEW.cancel_kind = 'athlete' THEN 'cancelled' ELSE 'removed' END;
      END IF;
    ELSIF TG_OP = 'UPDATE' AND OLD.status = 'skipped' AND NEW.status <> 'skipped' THEN
      v_action := 'restored';
      v_to := NEW.scheduled_date;
    ELSIF TG_OP = 'UPDATE' AND NEW.status <> 'skipped' AND NEW.scheduled_date <> OLD.scheduled_date THEN
      v_action := 'moved';
      v_from := OLD.scheduled_date;
      v_to := NEW.scheduled_date;
    ELSE
      RETURN NULL;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'workout_logs' THEN
    v_name := v_row ->> 'session_name';
  ELSE
    SELECT name INTO v_name FROM public.energy_sessions WHERE id = (v_row ->> 'energy_session_id')::uuid;
  END IF;
  v_role := CASE
    WHEN v_action = 'cancelled' THEN 'athlete'
    WHEN v_action = 'removed' AND TG_OP <> 'DELETE' THEN 'coach'
    WHEN v_uid = (v_row ->> 'athlete_id')::uuid THEN 'athlete'
    ELSE 'coach'
  END;

  INSERT INTO public.session_events (athlete_id, kind, ref_id, session_name, action, from_date, to_date, actor_id, actor_role, reason)
  VALUES (
    (v_row ->> 'athlete_id')::uuid,
    CASE TG_TABLE_NAME WHEN 'workout_logs' THEN 'workout' ELSE 'energy' END,
    (v_row ->> 'id')::uuid, v_name, v_action, v_from, v_to,
    (SELECT id FROM public.profiles WHERE id = v_uid), v_role,
    CASE WHEN v_action = 'cancelled' THEN v_row ->> 'cancel_reason' END
  );
  RETURN NULL;
END;
$fn$;

REVOKE ALL ON FUNCTION public.tg_session_state_before() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_session_journal() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS session_state_before ON public.workout_logs;
CREATE TRIGGER session_state_before BEFORE INSERT OR UPDATE ON public.workout_logs
  FOR EACH ROW EXECUTE FUNCTION public.tg_session_state_before();
DROP TRIGGER IF EXISTS session_journal ON public.workout_logs;
CREATE TRIGGER session_journal AFTER INSERT OR UPDATE OF status, scheduled_date OR DELETE ON public.workout_logs
  FOR EACH ROW EXECUTE FUNCTION public.tg_session_journal();

DROP TRIGGER IF EXISTS session_state_before ON public.energy_session_assignments;
CREATE TRIGGER session_state_before BEFORE INSERT OR UPDATE ON public.energy_session_assignments
  FOR EACH ROW EXECUTE FUNCTION public.tg_session_state_before();
DROP TRIGGER IF EXISTS session_journal ON public.energy_session_assignments;
CREATE TRIGGER session_journal AFTER INSERT OR UPDATE OF status, scheduled_date OR DELETE ON public.energy_session_assignments
  FOR EACH ROW EXECUTE FUNCTION public.tg_session_journal();

-- ── 4. Validation : le RPE noté sur une séance passée la valide ──────────────

CREATE OR REPLACE FUNCTION public.set_workout_rpe(p_log uuid, p_rpe smallint)
RETURNS public.workout_logs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row public.workout_logs;
BEGIN
  v_row := public._workout_log_for_write(p_log);
  IF p_rpe IS NOT NULL AND (p_rpe < 1 OR p_rpe > 10) THEN
    RAISE EXCEPTION 'RPE entre 1 et 10' USING ERRCODE = '22023';
  END IF;

  IF p_rpe IS NOT NULL AND v_row.status IN ('planned', 'in_progress', 'missed')
     AND v_row.scheduled_date < (now() AT TIME ZONE 'Europe/Paris')::date THEN
    UPDATE public.workout_logs
       SET rpe_score = p_rpe, status = 'completed', validation_source = 'rpe',
           completed_at = COALESCE(completed_at, now())
     WHERE id = p_log RETURNING * INTO v_row;
  ELSIF p_rpe IS NULL AND v_row.validation_source = 'rpe' THEN
    -- « Annuler » : la validation venait du RPE, elle part avec lui.
    UPDATE public.workout_logs
       SET rpe_score = NULL, status = 'planned', completed_at = NULL
     WHERE id = p_log RETURNING * INTO v_row;
  ELSE
    UPDATE public.workout_logs SET rpe_score = p_rpe WHERE id = p_log RETURNING * INTO v_row;
  END IF;
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_energy_rpe(p_assignment uuid, p_rpe smallint)
RETURNS public.energy_session_assignments
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row public.energy_session_assignments;
BEGIN
  v_row := public._energy_assignment_for_write(p_assignment);
  IF p_rpe IS NOT NULL AND (p_rpe < 1 OR p_rpe > 10) THEN
    RAISE EXCEPTION 'RPE entre 1 et 10' USING ERRCODE = '22023';
  END IF;

  IF p_rpe IS NOT NULL AND v_row.status IN ('planned', 'in_progress', 'missed')
     AND v_row.scheduled_date < (now() AT TIME ZONE 'Europe/Paris')::date THEN
    UPDATE public.energy_session_assignments
       SET rpe_score = p_rpe, status = 'completed', validation_source = 'rpe'
     WHERE id = p_assignment RETURNING * INTO v_row;
  ELSIF p_rpe IS NULL AND v_row.validation_source = 'rpe' THEN
    UPDATE public.energy_session_assignments
       SET rpe_score = NULL, status = 'planned'
     WHERE id = p_assignment RETURNING * INTO v_row;
  ELSE
    UPDATE public.energy_session_assignments SET rpe_score = p_rpe WHERE id = p_assignment RETURNING * INTO v_row;
  END IF;
  RETURN v_row;
END;
$$;

-- Validation explicite : elle remplace une clôture de nuit ou par le RPE.
CREATE OR REPLACE FUNCTION public.complete_workout(
  p_log    uuid,
  p_mods   jsonb    DEFAULT NULL,
  p_run_km numeric  DEFAULT NULL,
  p_rpe    smallint DEFAULT NULL
)
RETURNS public.workout_logs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row  public.workout_logs;
  v_mods jsonb;
BEGIN
  v_row := public._workout_log_for_write(p_log);
  IF p_mods IS NOT NULL AND jsonb_typeof(p_mods) <> 'object' THEN
    RAISE EXCEPTION 'Saisie invalide' USING ERRCODE = '22023';
  END IF;
  IF p_rpe IS NOT NULL AND (p_rpe < 1 OR p_rpe > 10) THEN
    RAISE EXCEPTION 'RPE entre 1 et 10' USING ERRCODE = '22023';
  END IF;
  IF p_run_km IS NOT NULL AND p_run_km < 0 THEN
    RAISE EXCEPTION 'Distance invalide' USING ERRCODE = '22023';
  END IF;

  v_mods := v_row.athlete_modifications;
  IF p_mods IS NOT NULL AND (p_mods - 'coachOverride') <> '{}'::jsonb THEN
    v_mods := COALESCE(v_mods, '{}'::jsonb) || (p_mods - 'coachOverride');
  END IF;

  UPDATE public.workout_logs
     SET status                = 'completed',
         validation_source     = NULL,
         completed_at          = COALESCE(completed_at, now()),
         athlete_modifications = v_mods,
         run_distance_km       = COALESCE(p_run_km, run_distance_km),
         rpe_score             = COALESCE(p_rpe, rpe_score)
   WHERE id = p_log
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_energy_assignment(
  p_assignment    uuid,
  p_block_logs    jsonb    DEFAULT NULL,
  p_notes         text     DEFAULT NULL,
  p_duration_min  integer  DEFAULT NULL,
  p_activity_url  text     DEFAULT NULL,
  p_activity_type text     DEFAULT NULL,
  p_distance_km   numeric  DEFAULT NULL,
  p_rpe           smallint DEFAULT NULL
)
RETURNS public.energy_session_assignments
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row public.energy_session_assignments;
BEGIN
  v_row := public._energy_assignment_for_write(p_assignment);
  IF p_block_logs IS NOT NULL AND jsonb_typeof(p_block_logs) <> 'object' THEN
    RAISE EXCEPTION 'Saisie des blocs invalide' USING ERRCODE = '22023';
  END IF;
  IF p_rpe IS NOT NULL AND (p_rpe < 1 OR p_rpe > 10) THEN
    RAISE EXCEPTION 'RPE entre 1 et 10' USING ERRCODE = '22023';
  END IF;
  IF p_duration_min IS NOT NULL AND p_duration_min < 0 THEN
    RAISE EXCEPTION 'Durée invalide' USING ERRCODE = '22023';
  END IF;
  IF p_distance_km IS NOT NULL AND p_distance_km < 0 THEN
    RAISE EXCEPTION 'Distance invalide' USING ERRCODE = '22023';
  END IF;
  IF p_activity_type IS NOT NULL AND p_activity_type NOT IN ('course', 'velo', 'rameur', 'natation', 'autre') THEN
    RAISE EXCEPTION 'Activité inconnue' USING ERRCODE = '22023';
  END IF;

  UPDATE public.energy_session_assignments
     SET status              = 'completed',
         validation_source   = NULL,
         block_logs          = COALESCE(block_logs, '{}'::jsonb) || COALESCE(p_block_logs, '{}'::jsonb),
         notes               = COALESCE(NULLIF(btrim(p_notes), ''), notes),
         actual_duration_min = COALESCE(p_duration_min, actual_duration_min),
         activity_url        = COALESCE(NULLIF(btrim(p_activity_url), ''), activity_url),
         activity_type       = COALESCE(p_activity_type, activity_type),
         distance_km         = CASE WHEN p_activity_type IS NOT NULL THEN p_distance_km
                                    ELSE COALESCE(p_distance_km, distance_km) END,
         rpe_score           = COALESCE(p_rpe, rpe_score)
   WHERE id = p_assignment
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

-- ── 5. Entretien de nuit ─────────────────────────────────────────────────────

-- Séances passées validées par défaut : RPE noté, ou au moins 80 % des séries
-- cochées. Une séance à peine commencée reste « à confirmer ».
CREATE OR REPLACE FUNCTION public.close_unfinished_workouts()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.workout_logs
     SET status            = 'completed',
         validation_source = CASE WHEN rpe_score IS NOT NULL THEN 'rpe' ELSE 'auto' END,
         completed_at      = COALESCE(completed_at, (scheduled_date + TIME '18:00') AT TIME ZONE 'UTC'),
         updated_at        = now()
   WHERE status IN ('planned', 'in_progress')
     AND scheduled_date < CURRENT_DATE
     AND (rpe_score IS NOT NULL OR (sets_total > 0 AND sets_done * 5 >= sets_total * 4));
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;

-- Sans aucune saisie, muscu comme endurance : « missed », jamais « à faire ».
CREATE OR REPLACE FUNCTION public.mark_missed_workouts()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_workouts integer;
  v_energy   integer;
BEGIN
  UPDATE public.workout_logs
     SET status = 'missed', updated_at = now()
   WHERE status = 'planned'
     AND scheduled_date < CURRENT_DATE
     AND rpe_score IS NULL
     AND NOT public.workout_log_has_entries(athlete_modifications)
     AND sets_done = 0;
  GET DIAGNOSTICS v_workouts = ROW_COUNT;

  UPDATE public.energy_session_assignments a
     SET status = 'missed'
   WHERE a.status = 'planned'
     AND a.scheduled_date < CURRENT_DATE
     AND a.rpe_score IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM jsonb_each(COALESCE(a.block_logs, '{}'::jsonb)) b WHERE b.value ->> 'done' = 'true'
     );
  GET DIAGNOSTICS v_energy = ROW_COUNT;
  RETURN v_workouts + v_energy;
END;
$fn$;

COMMENT ON FUNCTION public.mark_missed_workouts() IS
  'Marque missed les séances passées (muscu et endurance) sans aucune saisie ni RPE.';

-- ── 6. Début du coaching ─────────────────────────────────────────────────────

-- Activation d'un compte préparé par le coach.
CREATE OR REPLACE FUNCTION public.tg_profile_activated()
RETURNS trigger
LANGUAGE plpgsql SET search_path = public
AS $fn$
BEGIN
  IF coalesce(OLD.is_pending, false) AND NOT coalesce(NEW.is_pending, false) THEN
    NEW.activated_at := now();
  END IF;
  -- La date se choisit par le coach, jamais par l'athlète.
  IF NEW.coaching_start_date IS DISTINCT FROM OLD.coaching_start_date
     AND auth.uid() IS NOT NULL AND NOT public.is_coach_of(OLD.id) THEN
    RAISE EXCEPTION 'Seul le coach choisit le début du coaching' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.tg_profile_activated() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_profile_activated ON public.profiles;
CREATE TRIGGER trg_profile_activated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.tg_profile_activated();

-- Le co-coach a les mêmes droits que le référent sur cette date.
CREATE OR REPLACE FUNCTION public.guard_co_coach_profile_update()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  allowed text[] := ARRAY[
    'first_name', 'last_name', 'full_name', 'age', 'birth_date', 'height_cm',
    'gender', 'weight_kg', 'body_fat_pct', 'base_metabolism',
    'is_hyrox_athlete', 'hyrox_category', 'habit_tracker_enabled', 'home_hidden_sections',
    'coaching_start_date'
  ];
BEGIN
  IF auth.uid() IS NULL OR auth.uid() = OLD.id OR auth.uid() IS NOT DISTINCT FROM OLD.coach_id THEN
    RETURN NEW;
  END IF;
  IF NOT public.is_co_coach_of(OLD.id) THEN
    RETURN NEW;  -- autres cas (admin…) : policies existantes
  END IF;
  IF (to_jsonb(NEW) - allowed) IS DISTINCT FROM (to_jsonb(OLD) - allowed) THEN
    RAISE EXCEPTION 'Le co-coach ne peut pas modifier ce champ du profil' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- La date retenue : celle du coach, sinon la 1re séance prévue depuis
-- l'activation du compte. NULL : aucune séance, rien n'est exclu.
CREATE OR REPLACE FUNCTION public.coaching_start(p_athlete uuid)
RETURNS date
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_set   date;
  v_since date;
  v_first date;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (
    p_athlete = auth.uid()
    OR public.is_coach_of(p_athlete)
    OR public.staff_can(p_athlete, 'logs', 'read')
    OR public.staff_can(p_athlete, 'seances', 'read')
  ) THEN
    RAISE EXCEPTION 'Accès refusé' USING ERRCODE = '42501';
  END IF;
  SELECT coaching_start_date, (coalesce(activated_at, created_at) AT TIME ZONE 'Europe/Paris')::date
    INTO v_set, v_since FROM public.profiles WHERE id = p_athlete;
  IF v_set IS NOT NULL THEN
    RETURN v_set;
  END IF;
  SELECT min(d) INTO v_first FROM (
    SELECT min(scheduled_date) AS d FROM public.workout_logs
     WHERE athlete_id = p_athlete AND status <> 'skipped' AND scheduled_date >= v_since
    UNION ALL
    SELECT min(scheduled_date) FROM public.energy_session_assignments
     WHERE athlete_id = p_athlete AND status <> 'skipped' AND scheduled_date >= v_since
  ) x;
  RETURN v_first;
END;
$fn$;

REVOKE ALL ON FUNCTION public.coaching_start(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.coaching_start(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_coaching_start(p_athlete uuid, p_date date)
RETURNS date
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_coach_of(p_athlete) THEN
    RAISE EXCEPTION 'Accès refusé' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET coaching_start_date = p_date WHERE id = p_athlete;
  RETURN public.coaching_start(p_athlete);
END;
$fn$;

REVOKE ALL ON FUNCTION public.set_coaching_start(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_coaching_start(uuid, date) TO authenticated;
