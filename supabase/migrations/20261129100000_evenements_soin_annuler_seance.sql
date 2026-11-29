-- =============================================================================
-- Événements « Soin » et « Rendez-vous » + annulation d'une séance lancée par
-- erreur (décisions Hugo 2026-11-29).
--
-- 1. `athlete_life_events.kind` accepte 'soin' (kiné, ostéo, médecin) et 'rdv'.
--    Un événement n'est jamais une séance : il n'entre ni dans la charge, ni
--    dans les stats, ni dans l'adhérence (tables séparées des séances).
-- 2. `cancel_workout_entries(p_log)` : efface la saisie de l'athlète sur une
--    séance commencée mais pas réalisée (séries, commentaires, forme, exercices
--    ajoutés), garde l'adaptation du coach (`coachOverride`) et remet la séance
--    « à faire » (`planned`). Refuse une séance réalisée : validée, notée (RPE)
--    ou rattachée à une activité de montre (même règle que
--    deletePlannedWorkouts). Sans saisie restante, `athlete_modifications`
--    redevient NULL : la séance redevient supprimable par une replanification.
--
-- Additif : contrainte élargie, une fonction nouvelle. Aucune policy modifiée.
-- Rollback : rétablir la contrainte à ('stage','voyage','examen','autre')
-- (après avoir repassé les lignes 'soin' / 'rdv' en 'autre') ;
-- DROP FUNCTION public.cancel_workout_entries(uuid).
-- =============================================================================

-- ── 1. Types d'événements ────────────────────────────────────────────────────
ALTER TABLE public.athlete_life_events DROP CONSTRAINT IF EXISTS athlete_life_events_kind_check;
ALTER TABLE public.athlete_life_events
  ADD CONSTRAINT athlete_life_events_kind_check
  CHECK (kind IN ('stage', 'voyage', 'examen', 'soin', 'rdv', 'autre'));

COMMENT ON COLUMN public.athlete_life_events.kind IS 'stage | voyage | examen | soin (kiné, ostéo, médecin) | rdv | autre';

-- ── 2. Annuler une séance lancée par erreur ──────────────────────────────────
CREATE OR REPLACE FUNCTION public.cancel_workout_entries(p_log uuid)
RETURNS public.workout_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row  public.workout_logs;
  v_mods jsonb;
BEGIN
  v_row := public._workout_log_for_write(p_log);
  IF v_row.status = 'completed' OR v_row.rpe_score IS NOT NULL THEN
    RAISE EXCEPTION 'Séance déjà réalisée' USING ERRCODE = '55000';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.activity_plan_links l
     WHERE l.planned_kind = 'workout' AND l.planned_id = p_log AND l.status <> 'rejected'
  ) THEN
    RAISE EXCEPTION 'Séance rattachée à une activité de montre' USING ERRCODE = '55000';
  END IF;

  IF v_row.athlete_modifications ? 'coachOverride' THEN
    v_mods := jsonb_build_object('coachOverride', v_row.athlete_modifications -> 'coachOverride');
  ELSE
    v_mods := NULL;
  END IF;

  UPDATE public.workout_logs
     SET athlete_modifications = v_mods,
         status = CASE WHEN status = 'in_progress' THEN 'planned' ELSE status END,
         completed_at = NULL
   WHERE id = p_log
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_workout_entries(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_workout_entries(uuid) TO authenticated;

COMMENT ON FUNCTION public.cancel_workout_entries(uuid) IS
  'Annule une séance commencée par erreur : efface la saisie de l''athlète (garde coachOverride), remet planned. Refuse une séance validée, notée ou liée à la montre.';
