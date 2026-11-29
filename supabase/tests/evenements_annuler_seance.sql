-- Tests de 20261129100000_evenements_soin_annuler_seance.sql.
-- Toujours annulé. Données fictives uniquement (séances à J+500, sans rien en base).
--
-- Avant application :
--   (echo 'BEGIN;'; cat supabase/migrations/20261129100000_evenements_soin_annuler_seance.sql; \
--    sed -e '/^BEGIN;$/d' supabase/tests/evenements_annuler_seance.sql) > "$TMPDIR/evt.sql"
--   supabase db query --linked -f "$TMPDIR/evt.sql"
-- Après application : supabase db query --linked -f supabase/tests/evenements_annuler_seance.sql
-- Chaque ligne doit avoir ok = true.

BEGIN;

CREATE TEMP TABLE t_res (n serial, name text, ok boolean, detail text) ON COMMIT DROP;
GRANT ALL ON t_res TO anon, authenticated;
GRANT ALL ON SEQUENCE t_res_n_seq TO anon, authenticated;

CREATE TEMP TABLE t_ids ON COMMIT DROP AS
SELECT
  (SELECT a.id FROM profiles a
    WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id
      AND NOT coalesce(a.is_pending, false)
    ORDER BY a.id LIMIT 1) AS athlete,
  NULL::uuid AS coach, NULL::uuid AS other_coach,
  gen_random_uuid() AS started, gen_random_uuid() AS plain, gen_random_uuid() AS done,
  gen_random_uuid() AS rated, gen_random_uuid() AS watched, NULL::uuid AS act;
UPDATE t_ids SET coach = (SELECT coach_id FROM profiles WHERE id = t_ids.athlete);
UPDATE t_ids SET other_coach = (SELECT c.id FROM profiles c
    WHERE c.role IN ('coach', 'coach_athlete') AND c.id <> t_ids.coach AND c.id <> t_ids.athlete
      AND NOT EXISTS (SELECT 1 FROM athlete_co_coaches cc WHERE cc.athlete_id = t_ids.athlete AND cc.co_coach_id = c.id)
    ORDER BY c.id LIMIT 1);
GRANT SELECT ON t_ids TO anon, authenticated;

-- Séance commencée par erreur : séries + commentaire + adaptation du coach.
INSERT INTO workout_logs (id, athlete_id, session_id, session_name, scheduled_date, status, athlete_modifications)
SELECT started, athlete, 'test-cancel-' || started, 'Test annuler', current_date + 500, 'in_progress',
       '{"sessionSets":{"e1":[{"done":true,"kg":80,"reps":5}]},"sessionComment":"oups","addedExercises":[{"id":"x"}],"coachOverride":{"blocs":["coach"],"createdAt":"2026-01-01"}}'::jsonb
FROM t_ids;
-- Commencée, sans adaptation du coach.
INSERT INTO workout_logs (id, athlete_id, session_id, session_name, scheduled_date, status, athlete_modifications)
SELECT plain, athlete, 'test-cancel-' || plain, 'Test annuler 2', current_date + 500, 'planned',
       '{"sessionSets":{"e1":[{"kg":60}]}}'::jsonb
FROM t_ids;
-- Réalisée (validée).
INSERT INTO workout_logs (id, athlete_id, session_id, session_name, scheduled_date, status, completed_at, athlete_modifications)
SELECT done, athlete, 'test-cancel-' || done, 'Test faite', current_date + 500, 'completed', now(),
       '{"sessionSets":{"e1":[{"kg":60}]}}'::jsonb
FROM t_ids;
-- Notée (RPE) mais pas validée.
INSERT INTO workout_logs (id, athlete_id, session_id, session_name, scheduled_date, status, rpe_score, athlete_modifications)
SELECT rated, athlete, 'test-cancel-' || rated, 'Test notée', current_date + 500, 'planned', 7,
       '{"sessionSets":{"e1":[{"kg":60}]}}'::jsonb
FROM t_ids;
-- Rattachée à une activité de montre.
INSERT INTO workout_logs (id, athlete_id, session_id, session_name, scheduled_date, status, athlete_modifications)
SELECT watched, athlete, 'test-cancel-' || watched, 'Test montre', current_date + 500, 'planned',
       '{"sessionSets":{"e1":[{"kg":60}]}}'::jsonb
FROM t_ids;
WITH a AS (INSERT INTO provider_activities (athlete_id, source, external_id, started_at, local_date, sport, duration_s)
           SELECT athlete, 'coros', 'test-cancel-' || watched, (current_date + 500)::timestamptz, current_date + 500, 'strength', 3600
             FROM t_ids RETURNING id)
UPDATE t_ids SET act = (SELECT id FROM a);
DELETE FROM activity_plan_links WHERE activity_id = (SELECT act FROM t_ids) OR planned_id = (SELECT watched FROM t_ids);
INSERT INTO activity_plan_links (athlete_id, activity_id, source, planned_kind, planned_id, local_date, status)
SELECT athlete, act, 'coros', 'workout', watched, current_date + 500, 'confirmed' FROM t_ids;

INSERT INTO t_res (name, ok, detail)
SELECT '00 jeu de test', athlete IS NOT NULL AND coach IS NOT NULL AND other_coach IS NOT NULL AND act IS NOT NULL, NULL FROM t_ids;
INSERT INTO t_res (name, ok, detail) VALUES ('01 droits : anon sans EXECUTE, authenticated avec',
  NOT has_function_privilege('anon', 'public.cancel_workout_entries(uuid)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.cancel_workout_entries(uuid)', 'EXECUTE'), NULL);

-- ---------- AUTRE COACH ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', other_coach, 'role', 'authenticated')::text, true) FROM t_ids;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  PERFORM cancel_workout_entries((SELECT started FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('02 autre coach : refusé', false, 'exécuté');
EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('02 autre coach : refusé', SQLSTATE = '42501', SQLSTATE || ' ' || SQLERRM); END $$;
RESET ROLE;

-- ---------- ATHLÈTE ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', athlete, 'role', 'authenticated')::text, true) FROM t_ids;
SET LOCAL ROLE authenticated;

-- Événements « Soin » et « Rendez-vous »
INSERT INTO athlete_life_events (athlete_id, date_start, date_end, title, kind, unavailable)
SELECT athlete, '2001-03-05', '2001-03-05', 'Kiné test', 'soin', false FROM t_ids;
INSERT INTO athlete_life_events (athlete_id, date_start, date_end, title, kind, unavailable)
SELECT athlete, '2001-03-06', '2001-03-06', 'Dentiste test', 'rdv', false FROM t_ids;
INSERT INTO t_res (name, ok, detail)
SELECT '03 athlète : soin et rendez-vous enregistrés', count(*) = 2, count(*)::text
  FROM athlete_life_events e JOIN t_ids ON e.athlete_id = t_ids.athlete
 WHERE e.title IN ('Kiné test', 'Dentiste test') AND NOT e.unavailable;
DO $$ BEGIN
  INSERT INTO athlete_life_events (athlete_id, date_start, date_end, title, kind) SELECT athlete, '2001-03-05', '2001-03-05', 'x', 'fete' FROM t_ids;
  INSERT INTO t_res (name, ok, detail) VALUES ('04 type inconnu toujours refusé', false, 'ACCEPTÉ');
EXCEPTION WHEN check_violation THEN INSERT INTO t_res (name, ok, detail) VALUES ('04 type inconnu toujours refusé', true, SQLERRM); END $$;

-- Annuler une séance commencée
DO $$ DECLARE r workout_logs; BEGIN
  r := cancel_workout_entries((SELECT started FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('05 annuler : saisie effacée, adaptation du coach gardée, à faire',
    r.status = 'planned' AND r.athlete_modifications = '{"coachOverride":{"blocs":["coach"],"createdAt":"2026-01-01"}}'::jsonb
    AND NOT workout_log_has_entries(r.athlete_modifications) AND r.completed_at IS NULL,
    r.status || ' ' || coalesce(r.athlete_modifications::text, 'NULL'));
  r := cancel_workout_entries((SELECT plain FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('06 annuler sans adaptation : athlete_modifications NULL',
    r.status = 'planned' AND r.athlete_modifications IS NULL, coalesce(r.athlete_modifications::text, 'NULL'));
  r := cancel_workout_entries((SELECT plain FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('07 annuler deux fois : sans effet', r.athlete_modifications IS NULL, NULL);
END $$;

DO $$ BEGIN
  PERFORM cancel_workout_entries((SELECT done FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('08 séance validée : refusé', false, 'exécuté');
EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('08 séance validée : refusé', SQLSTATE = '55000', SQLSTATE || ' ' || SQLERRM); END $$;
DO $$ BEGIN
  PERFORM cancel_workout_entries((SELECT rated FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('09 séance notée : refusé', false, 'exécuté');
EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('09 séance notée : refusé', SQLSTATE = '55000', SQLSTATE || ' ' || SQLERRM); END $$;
DO $$ BEGIN
  PERFORM cancel_workout_entries((SELECT watched FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('10 séance liée à la montre : refusé', false, 'exécuté');
EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('10 séance liée à la montre : refusé', SQLSTATE = '55000', SQLSTATE || ' ' || SQLERRM); END $$;
RESET ROLE;

INSERT INTO t_res (name, ok, detail)
SELECT '11 séances réalisées intactes',
  (SELECT status = 'completed' AND workout_log_has_entries(athlete_modifications) FROM workout_logs WHERE id = (SELECT done FROM t_ids))
  AND (SELECT rpe_score = 7 AND workout_log_has_entries(athlete_modifications) FROM workout_logs WHERE id = (SELECT rated FROM t_ids))
  AND (SELECT workout_log_has_entries(athlete_modifications) FROM workout_logs WHERE id = (SELECT watched FROM t_ids)), NULL;

-- ---------- COACH ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', coach, 'role', 'authenticated')::text, true) FROM t_ids;
SET LOCAL ROLE authenticated;
INSERT INTO t_res (name, ok, detail)
SELECT '12 coach : voit le soin de son athlète', count(*) = 1, count(*)::text
  FROM athlete_life_events e JOIN t_ids ON e.athlete_id = t_ids.athlete WHERE e.title = 'Kiné test' AND e.kind = 'soin';
RESET ROLE;

SELECT name, ok, detail FROM t_res ORDER BY n;
ROLLBACK;
