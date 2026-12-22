-- Tests de 20261222220000_assiduite_etat_unique.sql (journal des séances,
-- RPE qui valide, entretien de nuit, début du coaching).
-- Usage (base de test liée, rien n'est conservé) :
--   { echo 'BEGIN;'; cat supabase/tests/session_state.sql; echo 'ROLLBACK;'; } > /tmp/x.sql
--   cd ~/agon-test-cli && supabase db query --linked -f /tmp/x.sql
-- Chaque ligne de résultat doit avoir ok = true.

CREATE TEMP TABLE t_ids AS
SELECT
  (SELECT a.id FROM profiles a JOIN profiles c ON c.id = a.coach_id
    WHERE a.role = 'athlete' AND a.coach_id <> a.id AND NOT coalesce(a.is_pending, false) ORDER BY c.is_admin LIMIT 1) AS athlete,
  NULL::uuid AS coach, NULL::uuid AS other,
  gen_random_uuid() AS w_move, gen_random_uuid() AS w_rpe, gen_random_uuid() AS w_low, gen_random_uuid() AS w_high,
  gen_random_uuid() AS w_empty, gen_random_uuid() AS w_del, gen_random_uuid() AS session, gen_random_uuid() AS esa,
  gen_random_uuid() AS esa_old;
UPDATE t_ids SET coach = (SELECT coach_id FROM profiles WHERE id = t_ids.athlete);
UPDATE t_ids SET other = (
  SELECT id FROM profiles p WHERE p.id <> t_ids.coach AND p.id <> t_ids.athlete AND p.role = 'athlete'
     AND coalesce(p.coach_id::text, '') <> t_ids.coach::text LIMIT 1);

INSERT INTO energy_sessions (id, name, session_kind, structure_type, intervals, created_by)
SELECT session, 'Test état énergie', 'vo2', 'fractionne', '[]'::jsonb, coach FROM t_ids;

INSERT INTO workout_logs (id, athlete_id, coach_id, session_id, session_name, scheduled_date, original_scheduled_date, status, athlete_modifications)
SELECT v.id, t.athlete, t.coach, 'test-' || v.name, v.name, v.day, v.day, 'planned', v.mods
FROM t_ids t CROSS JOIN LATERAL (VALUES
  (t.w_move,  'à déplacer', current_date + 30, NULL::jsonb),
  (t.w_rpe,   'à noter',    current_date - 3,  NULL),
  (t.w_low,   'peu faite',  current_date - 40, '{"sessionSets":{"e":[{"done":true,"kg":10},{"done":false},{"done":false}]}}'),
  (t.w_high,  'presque',    current_date - 3,  '{"sessionSets":{"e":[{"done":true},{"done":true},{"done":true},{"done":true},{"done":false}],"ajout-1":[{"done":false}]}}'),
  (t.w_empty, 'vide',       current_date - 45, NULL),
  (t.w_del,   'à retirer',  current_date + 20, NULL)
) AS v(id, name, day, mods);

INSERT INTO energy_session_assignments (id, athlete_id, coach_id, energy_session_id, scheduled_date, status)
SELECT esa, athlete, coach, session, current_date - 2, 'planned' FROM t_ids;
INSERT INTO energy_session_assignments (id, athlete_id, coach_id, energy_session_id, scheduled_date, status)
SELECT esa_old, athlete, coach, session, current_date - 60, 'planned' FROM t_ids;

CREATE TEMP TABLE t_res (name text, ok boolean, detail text);
GRANT ALL ON t_ids, t_res TO anon, authenticated;

INSERT INTO t_res
SELECT 'colonnes: séries prévues et faites (exercices ajoutés exclus)', sets_total = 5 AND sets_done = 4 AND NOT has_entries,
       sets_done || '/' || sets_total || ' ' || has_entries
FROM workout_logs WHERE id = (SELECT w_high FROM t_ids);

-- ---------- ATHLÈTE ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT athlete FROM t_ids), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ids record; r workout_logs; e energy_session_assignments; n int; BEGIN
  SELECT * INTO ids FROM t_ids;

  UPDATE workout_logs SET scheduled_date = current_date + 31, rescheduled_by_athlete = true WHERE id = ids.w_move RETURNING * INTO r;
  INSERT INTO t_res VALUES ('athlète: déplacer garde la date d''origine', r.original_scheduled_date = current_date + 30 AND NOT r.added_by_athlete, row_to_json(r)::text);

  UPDATE workout_logs SET status = 'skipped', cancel_reason = 'maladie', cancel_kind = 'coach' WHERE id = ids.w_move RETURNING * INTO r;
  INSERT INTO t_res VALUES ('athlète: repos = annulée par l''athlète (jamais « coach »)', r.cancel_kind = 'athlete' AND r.cancel_reason = 'maladie', row_to_json(r)::text);

  SELECT count(*) INTO n FROM session_events WHERE ref_id = ids.w_move AND athlete_id = ids.athlete;
  INSERT INTO t_res VALUES ('journal: déplacement + annulation, lus par l''athlète', n = 2, n::text);
  INSERT INTO t_res SELECT 'journal: annulation avec auteur et raison', actor_role = 'athlete' AND reason = 'maladie' AND actor_id = ids.athlete AND session_name = 'à déplacer', action || ' ' || actor_role
    FROM session_events WHERE ref_id = ids.w_move AND action = 'cancelled';

  BEGIN INSERT INTO session_events (athlete_id, kind, ref_id, action, actor_role) VALUES (ids.athlete, 'workout', ids.w_move, 'moved', 'athlete');
    INSERT INTO t_res VALUES ('journal: écriture directe refusée', false, 'inséré');
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res VALUES ('journal: écriture directe refusée', SQLSTATE = '42501', SQLSTATE); END;

  UPDATE workout_logs SET status = 'planned' WHERE id = ids.w_move RETURNING * INTO r;
  INSERT INTO t_res VALUES ('reprise: auteur et raison effacés', r.cancel_kind IS NULL AND r.cancel_reason IS NULL, row_to_json(r)::text);

  r := set_workout_rpe(ids.w_rpe, 7::smallint);
  INSERT INTO t_res VALUES ('RPE sur séance passée: validée', r.status = 'completed' AND r.validation_source = 'rpe' AND r.completed_at IS NOT NULL, row_to_json(r)::text);
  r := set_workout_rpe(ids.w_rpe, NULL);
  INSERT INTO t_res VALUES ('Annuler: validation retirée avec le RPE', r.status = 'planned' AND r.validation_source IS NULL AND r.completed_at IS NULL AND r.rpe_score IS NULL, row_to_json(r)::text);
  r := set_workout_rpe(ids.w_move, 5::smallint);
  INSERT INTO t_res VALUES ('RPE sur séance à venir: pas de validation', r.status = 'planned' AND r.rpe_score = 5, r.status);
  r := set_workout_rpe(ids.w_move, NULL);

  e := set_energy_rpe(ids.esa, 6::smallint);
  INSERT INTO t_res VALUES ('énergie: RPE valide', e.status = 'completed' AND e.validation_source = 'rpe', row_to_json(e)::text);
  e := reopen_energy_assignment(ids.esa);
  INSERT INTO t_res VALUES ('énergie: annulation efface l''origine de validation', e.status = 'planned' AND e.validation_source IS NULL, row_to_json(e)::text);

  INSERT INTO workout_logs (athlete_id, coach_id, session_id, session_name, scheduled_date, original_scheduled_date, status, rescheduled_by_athlete)
  VALUES (ids.athlete, ids.coach, 'test-plus', 'en plus', current_date, current_date, 'planned', true) RETURNING * INTO r;
  INSERT INTO t_res VALUES ('athlète: séance ajoutée = en plus', r.added_by_athlete, row_to_json(r)::text);

  INSERT INTO t_res VALUES ('début du coaching: l''athlète le lit', coaching_start(ids.athlete) IS NOT NULL, coaching_start(ids.athlete)::text);
  BEGIN PERFORM set_coaching_start(ids.athlete, current_date); INSERT INTO t_res VALUES ('début du coaching: l''athlète ne le change pas (RPC)', false, 'exécuté');
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res VALUES ('début du coaching: l''athlète ne le change pas (RPC)', SQLSTATE = '42501', SQLSTATE); END;
  BEGIN UPDATE profiles SET coaching_start_date = current_date WHERE id = ids.athlete;
    INSERT INTO t_res VALUES ('début du coaching: l''athlète ne le change pas (table)', false, 'modifié');
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res VALUES ('début du coaching: l''athlète ne le change pas (table)', SQLSTATE = '42501', SQLSTATE); END;
END $$;
RESET ROLE;

-- ---------- COACH ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT coach FROM t_ids), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ids record; r workout_logs; n int; d date; BEGIN
  SELECT * INTO ids FROM t_ids;
  UPDATE workout_logs SET status = 'skipped', moved_to = current_date + 33 WHERE id = ids.w_move RETURNING * INTO r;
  INSERT INTO t_res VALUES ('coach: déplacement = ancienne place sans annulation', r.cancel_kind IS NULL AND r.moved_to = current_date + 33, row_to_json(r)::text);
  INSERT INTO t_res SELECT 'journal: déplacement du coach', actor_role = 'coach' AND to_date = current_date + 33, actor_role
    FROM session_events WHERE ref_id = ids.w_move AND action = 'moved' AND actor_role = 'coach';

  DELETE FROM workout_logs WHERE id = ids.w_del;
  SELECT count(*) INTO n FROM session_events WHERE ref_id = ids.w_del AND action = 'removed' AND actor_role = 'coach';
  INSERT INTO t_res VALUES ('journal: suppression tracée', n = 1, n::text);

  d := set_coaching_start(ids.athlete, current_date - 100);
  INSERT INTO t_res VALUES ('début du coaching: choisi par le coach', d = current_date - 100 AND coaching_start(ids.athlete) = d, d::text);
END $$;
RESET ROLE;

-- ---------- AUTRE COMPTE ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT other FROM t_ids), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ids record; n int; BEGIN
  SELECT * INTO ids FROM t_ids;
  SELECT count(*) INTO n FROM session_events WHERE athlete_id = ids.athlete;
  INSERT INTO t_res VALUES ('autre: ne lit pas le journal', n = 0, n::text);
  BEGIN PERFORM coaching_start(ids.athlete); INSERT INTO t_res VALUES ('autre: début du coaching refusé', false, 'exécuté');
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res VALUES ('autre: début du coaching refusé', SQLSTATE = '42501', SQLSTATE); END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

-- ---------- ENTRETIEN DE NUIT ----------
SELECT * FROM run_workout_status_maintenance();
INSERT INTO t_res SELECT 'nuit: peu faite reste à confirmer (ni validée ni manquée)', status = 'planned', status FROM workout_logs WHERE id = (SELECT w_low FROM t_ids);
INSERT INTO t_res SELECT 'nuit: 80 % cochées = validée « auto »', status = 'completed' AND validation_source = 'auto', status FROM workout_logs WHERE id = (SELECT w_high FROM t_ids);
INSERT INTO t_res SELECT 'nuit: vide de plus de 30 jours = missed', status = 'missed', status FROM workout_logs WHERE id = (SELECT w_empty FROM t_ids);
INSERT INTO t_res SELECT 'nuit: endurance passée = missed', bool_and(status = 'missed'), string_agg(status, ',')
  FROM energy_session_assignments WHERE id IN ((SELECT esa FROM t_ids), (SELECT esa_old FROM t_ids));

-- ---------- SUPPRESSION DE COMPTE ----------
DO $$ DECLARE ids record; n int; BEGIN
  SELECT * INTO ids FROM t_ids;
  DELETE FROM auth.users WHERE id = ids.athlete;
  SELECT count(*) INTO n FROM session_events WHERE athlete_id = ids.athlete;
  INSERT INTO t_res VALUES ('compte supprimé: journal effacé, rien ne bloque', n = 0, n::text);
EXCEPTION WHEN OTHERS THEN INSERT INTO t_res VALUES ('compte supprimé: journal effacé, rien ne bloque', false, SQLSTATE || ' ' || SQLERRM);
END $$;

SELECT name, ok, left(detail, 90) AS detail FROM t_res;
