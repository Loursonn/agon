-- P45, étape 2 (23/12/2026) : des saisies complètes sans alourdir l'athlète.
--   1. quatre raisons de plus (temps, fatigue, matériel, motivation) ;
--   2. colonnes : valeurs prévues non confirmées, critère de validation, prévu figé ;
--   3. prévu figé : ce qui était prescrit au moment de la séance ;
--   4. validation : durée, critère, valeurs non confirmées, prévu affiché ;
--   5. « Ta semaine » : une réponse par séance (faite, pas faite, déplacée).
-- Rien n'est recalculé sur les séances passées. Le client en prod continue
-- d'appeler les mêmes fonctions : les nouveaux paramètres sont facultatifs.

-- ── 1. Raisons ───────────────────────────────────────────────────────────────

ALTER TABLE public.workout_logs DROP CONSTRAINT IF EXISTS workout_logs_cancel_reason_check;
ALTER TABLE public.workout_logs ADD CONSTRAINT workout_logs_cancel_reason_check CHECK (
  cancel_reason IN ('maladie', 'douleur', 'blessure', 'imprevu', 'autre', 'temps', 'fatigue', 'materiel', 'motivation'));

ALTER TABLE public.energy_session_assignments DROP CONSTRAINT IF EXISTS energy_session_assignments_cancel_reason_check;
ALTER TABLE public.energy_session_assignments ADD CONSTRAINT energy_session_assignments_cancel_reason_check CHECK (
  cancel_reason IN ('maladie', 'douleur', 'blessure', 'imprevu', 'autre', 'temps', 'fatigue', 'materiel', 'motivation'));

ALTER TABLE public.session_events DROP CONSTRAINT IF EXISTS session_events_reason_check;
ALTER TABLE public.session_events ADD CONSTRAINT session_events_reason_check CHECK (
  reason IN ('maladie', 'douleur', 'blessure', 'imprevu', 'autre', 'temps', 'fatigue', 'materiel', 'motivation'));

-- « review » : réponse donnée dans le bilan de la semaine. Pour la règle
-- d'état, c'est une validation de l'athlète comme une autre.
ALTER TABLE public.workout_logs DROP CONSTRAINT IF EXISTS workout_logs_validation_source_check;
ALTER TABLE public.workout_logs ADD CONSTRAINT workout_logs_validation_source_check CHECK (
  validation_source IN ('rpe', 'auto', 'review'));
ALTER TABLE public.energy_session_assignments DROP CONSTRAINT IF EXISTS energy_session_assignments_validation_source_check;
ALTER TABLE public.energy_session_assignments ADD CONSTRAINT energy_session_assignments_validation_source_check CHECK (
  validation_source IN ('rpe', 'auto', 'review'));

-- ── 2. Colonnes ──────────────────────────────────────────────────────────────

ALTER TABLE public.workout_logs
  ADD COLUMN IF NOT EXISTS criterion_met boolean,
  ADD COLUMN IF NOT EXISTS prescribed    jsonb;

ALTER TABLE public.energy_session_assignments
  ADD COLUMN IF NOT EXISTS criterion_met  boolean,
  ADD COLUMN IF NOT EXISTS prescribed     jsonb,
  ADD COLUMN IF NOT EXISTS planned_fields text[];

ALTER TABLE public.energy_session_assignments DROP CONSTRAINT IF EXISTS energy_session_assignments_planned_fields_check;
ALTER TABLE public.energy_session_assignments ADD CONSTRAINT energy_session_assignments_planned_fields_check CHECK (
  planned_fields <@ ARRAY['duree', 'distance', 'sport']::text[]);

ALTER TABLE public.energy_sessions
  ADD COLUMN IF NOT EXISTS success_criterion text;

COMMENT ON COLUMN public.workout_logs.criterion_met IS
  'Réponse de l''athlète au critère « Séance validée si… » ; NULL = pas de réponse';
COMMENT ON COLUMN public.energy_session_assignments.criterion_met IS
  'Réponse de l''athlète au critère « Séance validée si… » ; NULL = pas de réponse';
COMMENT ON COLUMN public.workout_logs.prescribed IS
  'Prévu figé : { v, at, name, occurrence, rank, blocs, success_criterion }. NULL : séance d''avant le 23/12/2026 ou pas encore faite ; blocs NULL : séance absente du programme';
COMMENT ON COLUMN public.energy_session_assignments.prescribed IS
  'Prévu figé : { v, at, session } où session reprend les champs d''energy_sessions au moment de la séance';
COMMENT ON COLUMN public.energy_session_assignments.planned_fields IS
  'Valeurs reprises du prévu et non confirmées par l''athlète (duree, distance, sport) ; vide = tout confirmé ; NULL = inconnu (avant le 23/12/2026)';
COMMENT ON COLUMN public.energy_sessions.success_criterion IS
  '« Séance validée si… » : l''athlète répond oui ou non à la fin';

-- ── 3. Prévu figé ────────────────────────────────────────────────────────────

-- Séance de musculation telle que le programme la donne maintenant.
CREATE OR REPLACE FUNCTION public._workout_prescribed(p_row public.workout_logs)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_prog  jsonb;
  v_over  jsonb := p_row.athlete_modifications -> 'coachOverride' -> 'blocs';
  v_rank  integer;
BEGIN
  SELECT s.item INTO v_prog
    FROM public.app_data d
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(d.value) = 'array' THEN d.value ELSE '[]'::jsonb END
    ) AS s(item)
   WHERE d.athlete_id = p_row.athlete_id AND d.key = 'asp:prog' AND s.item ->> 'id' = p_row.session_id
   LIMIT 1;

  SELECT count(*)::int + 1 INTO v_rank
    FROM public.workout_logs w
   WHERE w.athlete_id = p_row.athlete_id AND w.session_id = p_row.session_id
     AND w.id <> p_row.id AND w.status <> 'skipped' AND w.scheduled_date <= p_row.scheduled_date;

  IF jsonb_typeof(v_over) = 'array' AND jsonb_array_length(v_over) > 0 THEN
    -- Adaptation du jour : enregistrée à plat, une seule occurrence.
    RETURN jsonb_build_object('v', 1, 'at', now(), 'name', p_row.session_name, 'occurrence', 1, 'rank', v_rank,
                              'blocs', v_over, 'success_criterion',
                              COALESCE(p_row.athlete_modifications -> 'coachOverride' -> 'success_criterion', v_prog -> 'success_criterion'));
  END IF;
  RETURN jsonb_build_object('v', 1, 'at', now(), 'name', COALESCE(v_prog ->> 'name', p_row.session_name),
                            'occurrence', v_rank, 'rank', v_rank,
                            'blocs', v_prog -> 'blocs', 'success_criterion', v_prog -> 'success_criterion');
END;
$fn$;

CREATE OR REPLACE FUNCTION public._energy_prescribed(p_session uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
  SELECT jsonb_build_object('v', 1, 'at', now(), 'session', jsonb_build_object(
           'name', s.name, 'session_kind', s.session_kind, 'custom_kind', s.custom_kind,
           'structure_type', s.structure_type, 'modality', s.modality, 'format', s.format,
           'intervals', s.intervals, 'classique_structure', s.classique_structure,
           'total_duration_s', s.total_duration_s, 'total_distance_m', s.total_distance_m,
           'notes', s.notes, 'success_criterion', s.success_criterion))
    FROM public.energy_sessions s WHERE s.id = p_session;
$fn$;

REVOKE ALL ON FUNCTION public._workout_prescribed(public.workout_logs) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._energy_prescribed(uuid) FROM PUBLIC, anon, authenticated;

-- Le prévu se fige une fois : à la première saisie, à la validation, ou la nuit
-- où la séance passe « manquée ». Il s'efface si la séance redevient à faire.
CREATE OR REPLACE FUNCTION public.tg_workout_prescribed()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_entries     boolean := public.workout_log_has_entries(NEW.athlete_modifications) OR public.workout_sets_done(NEW.athlete_modifications) > 0;
  v_old_entries boolean := false;
  v_old_open    boolean := true;
BEGIN
  IF NEW.status = 'skipped' THEN
    RETURN NEW;
  END IF;
  IF NEW.status IN ('planned', 'in_progress') AND NOT v_entries AND NEW.rpe_score IS NULL THEN
    NEW.prescribed := NULL;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.prescribed IS NULL THEN
      NEW.prescribed := public._workout_prescribed(NEW);
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.prescribed IS DISTINCT FROM OLD.prescribed THEN
    RETURN NEW;  -- envoyé par l'app : ce que l'athlète avait sous les yeux
  END IF;

  v_old_entries := public.workout_log_has_entries(OLD.athlete_modifications) OR public.workout_sets_done(OLD.athlete_modifications) > 0;
  v_old_open := OLD.status IN ('planned', 'in_progress', 'skipped') AND NOT v_old_entries AND OLD.rpe_score IS NULL
                AND OLD.prescribed IS NULL;
  IF v_old_open
     -- Séance manquée faite plus tard : le programme du jour où elle est faite.
     OR (OLD.status = 'missed' AND v_entries AND NOT v_old_entries)
     -- Le coach adapte une séance commencée : c'est la nouvelle consigne.
     OR (NEW.status <> 'completed' AND OLD.prescribed IS NOT NULL
         AND (NEW.athlete_modifications -> 'coachOverride') IS DISTINCT FROM (OLD.athlete_modifications -> 'coachOverride'))
  THEN
    NEW.prescribed := public._workout_prescribed(NEW);
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.tg_energy_prescribed()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_started boolean := EXISTS (
    SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(NEW.block_logs) = 'object' THEN NEW.block_logs ELSE '{}'::jsonb END) b
     WHERE b.value ->> 'done' = 'true');
BEGIN
  IF NEW.status = 'skipped' THEN
    RETURN NEW;
  END IF;
  IF NEW.status IN ('planned', 'in_progress') AND NOT v_started AND NEW.rpe_score IS NULL THEN
    NEW.prescribed := NULL;
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.prescribed := COALESCE(NEW.prescribed, public._energy_prescribed(NEW.energy_session_id));
    RETURN NEW;
  END IF;
  IF NEW.prescribed IS DISTINCT FROM OLD.prescribed THEN
    RETURN NEW;
  END IF;
  IF (OLD.status IN ('planned', 'in_progress', 'skipped') AND OLD.rpe_score IS NULL AND OLD.prescribed IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(OLD.block_logs) = 'object' THEN OLD.block_logs ELSE '{}'::jsonb END) b
         WHERE b.value ->> 'done' = 'true'))
     OR NEW.energy_session_id <> OLD.energy_session_id
  THEN
    NEW.prescribed := public._energy_prescribed(NEW.energy_session_id);
  END IF;
  RETURN NEW;
END;
$fn$;

REVOKE ALL ON FUNCTION public.tg_workout_prescribed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_energy_prescribed() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS session_prescribed ON public.workout_logs;
CREATE TRIGGER session_prescribed BEFORE INSERT OR UPDATE ON public.workout_logs
  FOR EACH ROW EXECUTE FUNCTION public.tg_workout_prescribed();
DROP TRIGGER IF EXISTS session_prescribed ON public.energy_session_assignments;
CREATE TRIGGER session_prescribed BEFORE INSERT OR UPDATE ON public.energy_session_assignments
  FOR EACH ROW EXECUTE FUNCTION public.tg_energy_prescribed();

-- Prévu envoyé par l'app à la validation (séance faite hors ligne). Illisible
-- ou trop gros : ignoré, la validation ne se perd jamais pour ça.
CREATE OR REPLACE FUNCTION public._prescribed_clean(p jsonb, p_list text)
RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = public
AS $fn$
  SELECT CASE
    WHEN jsonb_typeof(p) = 'object' AND p ->> 'v' = '1' AND octet_length(p::text) < 400000
         AND jsonb_typeof(CASE p_list WHEN 'blocs' THEN p -> 'blocs' ELSE p -> 'session' -> 'intervals' END) = 'array'
    THEN p || jsonb_build_object('at', now()) END;
$fn$;
REVOKE ALL ON FUNCTION public._prescribed_clean(jsonb, text) FROM PUBLIC, anon, authenticated;

-- ── 4. Validation ────────────────────────────────────────────────────────────
-- L'ancienne signature est retirée dans la même transaction : deux fonctions du
-- même nom rendraient l'appel ambigu. L'app en prod, qui envoie moins de
-- paramètres, appelle la nouvelle sans changement.

DROP FUNCTION IF EXISTS public.complete_workout(uuid, jsonb, numeric, smallint);
CREATE OR REPLACE FUNCTION public.complete_workout(
  p_log           uuid,
  p_mods          jsonb    DEFAULT NULL,
  p_run_km        numeric  DEFAULT NULL,
  p_rpe           smallint DEFAULT NULL,
  p_duration_s    integer  DEFAULT NULL,
  p_criterion_met boolean  DEFAULT NULL,
  p_prescribed    jsonb    DEFAULT NULL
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
  IF p_duration_s IS NOT NULL AND (p_duration_s <= 0 OR p_duration_s > 43200) THEN
    RAISE EXCEPTION 'Durée invalide' USING ERRCODE = '22023';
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
         rpe_score             = COALESCE(p_rpe, rpe_score),
         duration_s            = COALESCE(p_duration_s, duration_s),
         criterion_met         = COALESCE(p_criterion_met, criterion_met),
         prescribed            = CASE WHEN status = 'completed' THEN prescribed
                                      ELSE COALESCE(public._prescribed_clean(p_prescribed, 'blocs'), prescribed) END
   WHERE id = p_log
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.complete_workout(uuid, jsonb, numeric, smallint, integer, boolean, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_workout(uuid, jsonb, numeric, smallint, integer, boolean, jsonb) TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.complete_energy_assignment(uuid, jsonb, text, integer, text, text, numeric, smallint);
CREATE OR REPLACE FUNCTION public.complete_energy_assignment(
  p_assignment     uuid,
  p_block_logs     jsonb    DEFAULT NULL,
  p_notes          text     DEFAULT NULL,
  p_duration_min   integer  DEFAULT NULL,
  p_activity_url   text     DEFAULT NULL,
  p_activity_type  text     DEFAULT NULL,
  p_distance_km    numeric  DEFAULT NULL,
  p_rpe            smallint DEFAULT NULL,
  p_planned_fields text[]   DEFAULT NULL,
  p_criterion_met  boolean  DEFAULT NULL,
  p_prescribed     jsonb    DEFAULT NULL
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
  IF NOT COALESCE(p_planned_fields, '{}') <@ ARRAY['duree', 'distance', 'sport'] THEN
    RAISE EXCEPTION 'Valeur prévue inconnue' USING ERRCODE = '22023';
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
         rpe_score           = COALESCE(p_rpe, rpe_score),
         planned_fields      = COALESCE(p_planned_fields, planned_fields),
         criterion_met       = COALESCE(p_criterion_met, criterion_met),
         prescribed          = CASE WHEN status = 'completed' THEN prescribed
                                    ELSE COALESCE(public._prescribed_clean(p_prescribed, 'session'), prescribed) END
   WHERE id = p_assignment
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.complete_energy_assignment(uuid, jsonb, text, integer, text, text, numeric, smallint, text[], boolean, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_energy_assignment(uuid, jsonb, text, integer, text, text, numeric, smallint, text[], boolean, jsonb) TO authenticated, service_role;

-- Annuler une validation efface aussi la durée, la réponse au critère et la
-- marque « prévu, non confirmé ».
CREATE OR REPLACE FUNCTION public.reopen_workout(p_log uuid)
RETURNS public.workout_logs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row public.workout_logs;
BEGIN
  v_row := public._workout_log_for_write(p_log);
  IF v_row.status <> 'completed' THEN
    RETURN v_row;
  END IF;
  UPDATE public.workout_logs
     SET status = 'planned', completed_at = NULL, rpe_score = NULL, duration_s = NULL, criterion_met = NULL
   WHERE id = p_log
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.reopen_energy_assignment(p_assignment uuid)
RETURNS public.energy_session_assignments
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row public.energy_session_assignments;
BEGIN
  v_row := public._energy_assignment_for_write(p_assignment);
  UPDATE public.energy_session_assignments
     SET status              = 'planned',
         block_logs          = '{}'::jsonb,
         rpe_score           = NULL,
         actual_duration_min = NULL,
         activity_type       = NULL,
         distance_km         = NULL,
         planned_fields      = NULL,
         criterion_met       = NULL
   WHERE id = p_assignment
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

-- ── 5. « Ta semaine » : une réponse par séance ───────────────────────────────
-- Réponse absolue : elle dit où la séance doit finir, quel que soit l'envoi
-- d'avant (file hors ligne). `p_from` = le jour où elle était prévue.
--   done    faite, au jour prévu
--   missed  pas faite, avec sa raison ; la saisie éventuelle est gardée
--   moved   `p_date` passé ou aujourd'hui : faite ce jour-là ; à venir : à faire
--   undo    retour au jour prévu, sans réponse
-- Une séance que l'athlète a validée ou notée ailleurs n'est jamais modifiée.
CREATE OR REPLACE FUNCTION public.answer_session(
  p_kind   text,
  p_id     uuid,
  p_answer text,
  p_from   date,
  p_reason text DEFAULT NULL,
  p_date   date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today  date := (now() AT TIME ZONE 'Europe/Paris')::date;
  v_w      public.workout_logs;
  v_e      public.energy_session_assignments;
  v_other  public.workout_logs;
  v_owner  uuid;
  v_cur    date;
  v_orig   date;
  v_state  text;
  v_source text;
  v_rpe    smallint;
  v_day    date;
  v_status text;
BEGIN
  IF p_kind = 'workout' THEN
    v_w := public._workout_log_for_write(p_id);
    v_owner := v_w.athlete_id; v_cur := v_w.scheduled_date; v_orig := v_w.original_scheduled_date;
    v_state := v_w.status; v_source := v_w.validation_source; v_rpe := v_w.rpe_score;
  ELSIF p_kind = 'energy' THEN
    v_e := public._energy_assignment_for_write(p_id);
    v_owner := v_e.athlete_id; v_cur := v_e.scheduled_date;
    v_state := v_e.status; v_source := v_e.validation_source; v_rpe := v_e.rpe_score;
  ELSE
    RAISE EXCEPTION 'Type de séance inconnu' USING ERRCODE = '22023';
  END IF;
  IF v_owner <> auth.uid() THEN
    RAISE EXCEPTION 'Seul l''athlète répond pour ses séances' USING ERRCODE = '42501';
  END IF;
  IF v_rpe IS NOT NULL OR (v_state = 'completed' AND COALESCE(v_source, '') NOT IN ('review', 'auto')) THEN
    RAISE EXCEPTION 'Séance déjà validée' USING ERRCODE = '55000';
  END IF;
  -- Le jour prévu reste proche du jour actuel, même après une 1re réponse.
  IF p_from IS NULL OR abs(p_from - v_cur) > 21 THEN
    RAISE EXCEPTION 'Jour prévu invalide' USING ERRCODE = '22023';
  END IF;

  IF p_answer = 'done' THEN
    v_day := p_from; v_status := 'completed';
  ELSIF p_answer = 'missed' THEN
    IF p_reason IS NULL THEN
      RAISE EXCEPTION 'Raison obligatoire' USING ERRCODE = '22023';
    END IF;
    v_day := p_from; v_status := 'skipped';
  ELSIF p_answer = 'moved' THEN
    IF p_date IS NULL OR p_date < date_trunc('week', p_from)::date OR p_date > v_today + 14 THEN
      RAISE EXCEPTION 'Jour invalide' USING ERRCODE = '22023';
    END IF;
    -- Jour passé de la même semaine : faite ce jour-là. Semaine suivante (même
    -- aujourd'hui, le lundi du bilan) : à faire.
    v_day := p_date;
    v_status := CASE WHEN p_date <= v_today AND p_date < date_trunc('week', p_from)::date + 7 THEN 'completed' ELSE 'planned' END;
  ELSIF p_answer = 'undo' THEN
    v_day := p_from; v_status := 'planned';
  ELSE
    RAISE EXCEPTION 'Réponse inconnue' USING ERRCODE = '22023';
  END IF;
  IF p_answer = 'done' AND p_from > v_today THEN
    RAISE EXCEPTION 'Séance à venir' USING ERRCODE = '22023';
  END IF;

  IF p_kind = 'energy' THEN
    UPDATE public.energy_session_assignments
       SET status            = v_status,
           scheduled_date    = v_day,
           validation_source = CASE WHEN v_status = 'completed' THEN 'review' END,
           cancel_kind       = CASE WHEN v_status = 'skipped' THEN 'athlete' END,
           cancel_reason     = CASE WHEN v_status = 'skipped' THEN p_reason END,
           moved_to          = NULL,
           updated_at        = now()
     WHERE id = p_id
    RETURNING * INTO v_e;
    RETURN jsonb_build_object('id', v_e.id, 'status', v_e.status, 'date', v_e.scheduled_date);
  END IF;

  -- La même séance du programme occupe déjà ce jour (index unique). Une ligne
  -- retirée et sans saisie laisse sa place ; sinon l'athlète choisit un autre jour.
  IF v_day <> v_cur THEN
    SELECT * INTO v_other FROM public.workout_logs
     WHERE athlete_id = v_w.athlete_id AND session_id = v_w.session_id AND scheduled_date = v_day AND id <> p_id
     FOR UPDATE;
    IF FOUND THEN
      IF v_other.status <> 'skipped' OR v_other.rpe_score IS NOT NULL OR v_other.has_entries OR v_other.sets_done > 0 THEN
        RAISE EXCEPTION 'Cette séance est déjà prévue ou faite ce jour-là' USING ERRCODE = '23505';
      END IF;
      -- La séance garde son identifiant et sa saisie : la ligne retirée prend
      -- l'ancien jour (l'index unique impose un passage par une date libre).
      UPDATE public.workout_logs SET scheduled_date = DATE '1900-01-01' + (random() * 30000)::int WHERE id = v_other.id;
    END IF;
  END IF;

  UPDATE public.workout_logs
     SET status                 = v_status,
         scheduled_date         = v_day,
         validation_source      = CASE WHEN v_status = 'completed' THEN 'review' END,
         completed_at           = CASE WHEN v_status = 'completed' THEN (v_day + TIME '18:00') AT TIME ZONE 'UTC' END,
         cancel_kind            = CASE WHEN v_status = 'skipped' THEN 'athlete' END,
         cancel_reason          = CASE WHEN v_status = 'skipped' THEN p_reason END,
         moved_to               = NULL,
         rescheduled_by_athlete = CASE WHEN p_answer = 'moved' AND v_day <> p_from THEN true
                                       WHEN v_cur <> v_day AND v_day = COALESCE(v_orig, v_day) THEN false
                                       ELSE rescheduled_by_athlete END
   WHERE id = p_id
  RETURNING * INTO v_w;
  IF v_other.id IS NOT NULL THEN
    UPDATE public.workout_logs
       SET scheduled_date = v_cur, original_scheduled_date = v_other.original_scheduled_date
     WHERE id = v_other.id;
  END IF;
  RETURN jsonb_build_object('id', v_w.id, 'status', v_w.status, 'date', v_w.scheduled_date);
END;
$$;
REVOKE ALL ON FUNCTION public.answer_session(text, uuid, text, date, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.answer_session(text, uuid, text, date, text, date) TO authenticated;
