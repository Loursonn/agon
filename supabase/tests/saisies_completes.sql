-- Tests de 20261223100000_saisies_completes.sql (raisons, durée, valeurs non
-- confirmées, critère, prévu figé, réponses du bilan de la semaine).
-- Usage (base de test liée, rien n'est conservé) :
--   { echo 'BEGIN;'; cat supabase/tests/saisies_completes.sql; echo 'ROLLBACK;'; } > /tmp/x.sql
--   cd ~/agon-test-cli && supabase db query --linked -f /tmp/x.sql
-- Chaque ligne de résultat doit avoir ok = true.

CREATE TEMP TABLE t_ids AS
SELECT
  (SELECT a.id FROM profiles a JOIN profiles c ON c.id = a.coach_id
    WHERE a.role = 'athlete' AND a.coach_id <> a.id AND NOT coalesce(a.is_pending, false) ORDER BY c.is_admin LIMIT 1) AS athlete,
  NULL::uuid AS coach, NULL::uuid AS other,
  gen_random_uuid() AS w1, gen_random_uuid() AS w2, gen_random_uuid() AS w3, gen_random_uuid() AS w4, gen_random_uuid() AS w5,
  gen_random_uuid() AS wx, gen_random_uuid() AS wu, gen_random_uuid() AS session, gen_random_uuid() AS e1, gen_random_uuid() AS e2,
  (now() AT TIME ZONE 'Europe/Paris')::date AS today;
UPDATE t_ids SET coach = (SELECT coach_id FROM profiles WHERE id = t_ids.athlete);
UPDATE t_ids SET other = (
  SELECT id FROM profiles p WHERE p.id <> t_ids.coach AND p.id <> t_ids.athlete AND p.role = 'athlete'
     AND coalesce(p.coach_id::text, '') <> t_ids.coach::text LIMIT 1);

-- Programme fictif de l'athlète, le temps du test.
INSERT INTO app_data (athlete_id, key, value)
SELECT athlete, 'asp:prog', '[{"id":"t-prog","name":"Test force","short":"TF","success_criterion":{"1":"100 kg"},"blocs":[{"id":"b","name":"Force","exercices":[{"id":"e","params":{"nb_series":4}}]}]}]'::jsonb FROM t_ids
ON CONFLICT (athlete_id, key) DO UPDATE SET value = EXCLUDED.value;

INSERT INTO energy_sessions (id, name, session_kind, structure_type, intervals, created_by, total_duration_s, success_criterion)
SELECT session, 'Test seuil', 'seuil', 'fractionne', '[{"id":"i1","type":"interval","role":"work"}]'::jsonb, coach, 3600, '4:10 tenu' FROM t_ids;

INSERT INTO workout_logs (id, athlete_id, coach_id, session_id, session_name, scheduled_date, original_scheduled_date, status)
SELECT v.id, t.athlete, t.coach, v.sid, 'Test force', v.day, v.day, v.status
FROM t_ids t CROSS JOIN LATERAL (VALUES
  (t.w1, 't-prog', t.today - 20, 'planned'),
  (t.w2, 't-prog', t.today - 3,  'missed'),
  (t.w3, 't-prog', t.today - 2,  'planned'),
  (t.wx, 't-prog', t.today - 1,  'skipped'),
  (t.w4, 't-prog', t.today,      'planned'),
  (t.w5, 't-prog', t.today - 40, 'planned'),
  (t.wu, 't-inconnue', t.today - 5, 'planned')
) AS v(id, sid, day, status);
INSERT INTO energy_session_assignments (id, athlete_id, coach_id, energy_session_id, scheduled_date, status)
SELECT v.id, t.athlete, t.coach, t.session, v.day, 'planned'
FROM t_ids t CROSS JOIN LATERAL (VALUES (t.e1, t.today - 3), (t.e2, t.today - 2)) AS v(id, day);

CREATE TEMP TABLE t_res (n serial, name text, ok boolean, detail text);
GRANT ALL ON t_ids, t_res TO anon, authenticated;
GRANT ALL ON SEQUENCE t_res_n_seq TO anon, authenticated;

INSERT INTO t_res (name, ok, detail)
SELECT 'prévu: rien de figé avant la séance, figé quand elle passe manquée',
       (SELECT prescribed IS NULL FROM workout_logs WHERE id = w1) AND (SELECT prescribed -> 'blocs' IS NOT NULL FROM workout_logs WHERE id = w2), '' FROM t_ids;
INSERT INTO t_res (name, ok, detail)
SELECT 'droits: anon ne peut rien appeler, une seule fonction par nom',
       NOT has_function_privilege('anon', 'public.answer_session(text,uuid,text,date,text,date)', 'EXECUTE')
       AND NOT has_function_privilege('anon', 'public.complete_workout(uuid,jsonb,numeric,smallint,integer,boolean,jsonb)', 'EXECUTE')
       AND NOT has_function_privilege('authenticated', 'public._workout_prescribed(public.workout_logs)', 'EXECUTE')
       AND (SELECT count(*) FROM pg_proc WHERE proname IN ('complete_workout', 'complete_energy_assignment')) = 2, '';

-- ---------- ATHLÈTE ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT athlete FROM t_ids), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ids record; r workout_logs; e energy_session_assignments; j jsonb; BEGIN
  SELECT * INTO ids FROM t_ids;

  -- Appel de l'app déjà en prod : quatre paramètres.
  r := complete_workout(p_log => ids.w1, p_mods => '{"sessionSets":{"e":[{"done":true,"kg":100}]}}', p_run_km => NULL, p_rpe => NULL);
  INSERT INTO t_res (name, ok, detail) VALUES ('ancien appel: validée, prévu figé par la base (occurrence 2)',
    r.status = 'completed' AND r.duration_s IS NULL AND r.prescribed ->> 'occurrence' = '2' AND jsonb_array_length(r.prescribed -> 'blocs') = 1, r.prescribed::text);
  r := complete_workout(p_log => ids.w1, p_rpe => 7::smallint, p_duration_s => 3720, p_criterion_met => true,
                        p_prescribed => '{"v":1,"blocs":[]}');
  INSERT INTO t_res (name, ok, detail) VALUES ('durée et critère enregistrés, prévu déjà figé gardé',
    r.duration_s = 3720 AND r.criterion_met AND jsonb_array_length(r.prescribed -> 'blocs') = 1, r.duration_s::text);
  BEGIN PERFORM complete_workout(p_log => ids.w1, p_duration_s => 90000); INSERT INTO t_res (name, ok) VALUES ('durée absurde refusée', false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('durée absurde refusée', SQLSTATE = '22023', SQLSTATE); END;

  r := complete_workout(p_log => ids.w5, p_prescribed => '{"v":1,"occurrence":9,"blocs":[{"id":"hors-ligne"}]}');
  INSERT INTO t_res (name, ok, detail) VALUES ('prévu affiché hors ligne: gardé', r.prescribed -> 'blocs' -> 0 ->> 'id' = 'hors-ligne' AND r.prescribed ? 'at', r.prescribed::text);
  r := reopen_workout(ids.w5);
  INSERT INTO t_res (name, ok, detail) VALUES ('réouverture: prévu, durée et critère effacés', r.prescribed IS NULL AND r.duration_s IS NULL AND r.criterion_met IS NULL, r.status);
  r := complete_workout(p_log => ids.w5, p_prescribed => '{"n":"importe quoi"}');
  INSERT INTO t_res (name, ok, detail) VALUES ('prévu illisible: ignoré, séance validée quand même', r.status = 'completed' AND r.prescribed ->> 'occurrence' = '1', r.prescribed::text);
  r := complete_workout(p_log => ids.wu);
  INSERT INTO t_res (name, ok, detail) VALUES ('séance absente du programme: blocs vides, pas de nouvelle lecture', r.prescribed IS NOT NULL AND r.prescribed ->> 'blocs' IS NULL, r.prescribed::text);

  -- Endurance
  e := complete_energy_assignment(p_assignment => ids.e1, p_duration_min => 60, p_activity_type => 'course', p_distance_km => 12,
                                  p_planned_fields => ARRAY['duree', 'distance', 'sport'], p_criterion_met => false);
  INSERT INTO t_res (name, ok, detail) VALUES ('endurance: prévu non confirmé stocké, critère non, prévu figé',
    e.planned_fields = ARRAY['duree', 'distance', 'sport'] AND e.criterion_met = false AND e.prescribed -> 'session' ->> 'success_criterion' = '4:10 tenu', e.prescribed::text);
  e := complete_energy_assignment(p_assignment => ids.e1, p_duration_min => 64, p_planned_fields => ARRAY['sport']);
  INSERT INTO t_res (name, ok, detail) VALUES ('endurance: valeur corrigée = confirmée', e.planned_fields = ARRAY['sport'] AND e.actual_duration_min = 64, e.planned_fields::text);
  e := reopen_energy_assignment(ids.e1);
  INSERT INTO t_res (name, ok, detail) VALUES ('endurance: réouverture efface tout', e.planned_fields IS NULL AND e.criterion_met IS NULL AND e.prescribed IS NULL, e.status);
  BEGIN PERFORM complete_energy_assignment(p_assignment => ids.e1, p_planned_fields => ARRAY['poids']); INSERT INTO t_res (name, ok) VALUES ('champ prévu inconnu refusé', false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('champ prévu inconnu refusé', SQLSTATE = '22023', SQLSTATE); END;

  -- « Ta semaine »
  j := answer_session('workout', ids.w2, 'missed', ids.today - 3, 'fatigue');
  SELECT * INTO r FROM workout_logs WHERE id = ids.w2;
  INSERT INTO t_res (name, ok, detail) VALUES ('pas faite: annulée par l''athlète, raison gardée, prévu gardé',
    r.status = 'skipped' AND r.cancel_kind = 'athlete' AND r.cancel_reason = 'fatigue' AND r.prescribed IS NOT NULL, j::text);
  INSERT INTO t_res (name, ok, detail) SELECT 'pas faite: au journal avec sa raison', count(*) = 1, count(*)::text FROM session_events WHERE ref_id = ids.w2 AND action = 'cancelled' AND reason = 'fatigue';
  j := answer_session('workout', ids.w2, 'done', ids.today - 3);
  SELECT * INTO r FROM workout_logs WHERE id = ids.w2;
  INSERT INTO t_res (name, ok, detail) VALUES ('changer d''avis: faite, raison effacée', r.status = 'completed' AND r.validation_source = 'review' AND r.cancel_reason IS NULL AND r.prescribed IS NOT NULL, j::text);
  j := answer_session('workout', ids.w2, 'undo', ids.today - 3);
  SELECT * INTO r FROM workout_logs WHERE id = ids.w2;
  INSERT INTO t_res (name, ok, detail) VALUES ('annuler la réponse: à faire, au même jour', r.status = 'planned' AND r.completed_at IS NULL AND r.validation_source IS NULL AND r.scheduled_date = ids.today - 3, j::text);

  -- Déplacée à un jour où dort une ligne retirée.
  j := answer_session('workout', ids.w3, 'moved', ids.today - 2, NULL, ids.today - 1);
  SELECT * INTO r FROM workout_logs WHERE id = ids.w3;
  INSERT INTO t_res (name, ok, detail) VALUES ('déplacée à un jour passé: faite ce jour-là, même identifiant',
    -- Semaine suivante (test lancé un mardi) : à faire, jamais faite d'office.
    r.status = CASE WHEN ids.today - 1 < date_trunc('week', ids.today - 2)::date + 7 THEN 'completed' ELSE 'planned' END AND r.scheduled_date = ids.today - 1 AND r.original_scheduled_date = ids.today - 2 AND r.rescheduled_by_athlete, j::text);
  INSERT INTO t_res (name, ok, detail) SELECT 'la ligne retirée a pris l''ancien jour', status = 'skipped' AND scheduled_date = ids.today - 2, scheduled_date::text FROM workout_logs WHERE id = ids.wx;
  j := answer_session('workout', ids.w3, 'undo', ids.today - 2);
  SELECT * INTO r FROM workout_logs WHERE id = ids.w3;
  INSERT INTO t_res (name, ok, detail) VALUES ('retour au jour prévu', r.status = 'planned' AND r.scheduled_date = ids.today - 2 AND NOT r.rescheduled_by_athlete, j::text);
  BEGIN PERFORM answer_session('workout', ids.w3, 'moved', ids.today - 2, NULL, ids.today); INSERT INTO t_res (name, ok) VALUES ('jour déjà pris: refusé', false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('jour déjà pris: refusé', SQLSTATE = '23505', SQLSTATE); END;
  j := answer_session('energy', ids.e2, 'moved', ids.today - 2, NULL, ids.today + 3);
  SELECT * INTO e FROM energy_session_assignments WHERE id = ids.e2;
  INSERT INTO t_res (name, ok, detail) VALUES ('déplacée à un jour à venir: à faire', e.status = 'planned' AND e.scheduled_date = ids.today + 3 AND e.original_scheduled_date = ids.today - 2 AND e.prescribed IS NULL, j::text);
  j := answer_session('energy', ids.e2, 'moved', date_trunc('week', ids.today)::date - 1, NULL, ids.today);
  SELECT * INTO e FROM energy_session_assignments WHERE id = ids.e2;
  INSERT INTO t_res (name, ok, detail) VALUES ('séance de la semaine passée remise à aujourd''hui: à faire', e.status = 'planned' AND e.scheduled_date = ids.today, j::text);
  j := answer_session('energy', ids.e2, 'missed', ids.today - 2, 'temps');
  SELECT * INTO e FROM energy_session_assignments WHERE id = ids.e2;
  INSERT INTO t_res (name, ok, detail) VALUES ('dernière réponse seule: revenue au jour prévu, pas faite', e.status = 'skipped' AND e.scheduled_date = ids.today - 2 AND e.cancel_reason = 'temps', j::text);

  BEGIN PERFORM answer_session('workout', ids.w1, 'missed', ids.today - 20, 'temps'); INSERT INTO t_res (name, ok) VALUES ('séance validée et notée: jamais modifiée', false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('séance validée et notée: jamais modifiée', SQLSTATE = '55000', SQLSTATE); END;
  BEGIN PERFORM answer_session('workout', ids.w3, 'missed', ids.today - 2); INSERT INTO t_res (name, ok) VALUES ('pas faite sans raison: refusée', false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('pas faite sans raison: refusée', SQLSTATE = '22023', SQLSTATE); END;
  BEGIN PERFORM answer_session('workout', ids.w3, 'missed', ids.today - 2, 'flemme'); INSERT INTO t_res (name, ok) VALUES ('raison inconnue: refusée', false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('raison inconnue: refusée', SQLSTATE = '23514', SQLSTATE); END;
END $$;

-- ---------- AUTRES ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT other FROM t_ids), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ids record; BEGIN
  SELECT * INTO ids FROM t_ids;
  BEGIN PERFORM answer_session('workout', ids.w3, 'done', ids.today - 2); INSERT INTO t_res (name, ok) VALUES ('autre athlète: refusé', false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('autre athlète: refusé', SQLSTATE = '42501', SQLSTATE); END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT coach FROM t_ids), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ids record; r workout_logs; BEGIN
  SELECT * INTO ids FROM t_ids;
  BEGIN PERFORM answer_session('workout', ids.w3, 'done', ids.today - 2); INSERT INTO t_res (name, ok) VALUES ('coach: ne répond pas à la place de l''athlète', false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO t_res (name, ok, detail) VALUES ('coach: ne répond pas à la place de l''athlète', SQLSTATE = '42501', SQLSTATE); END;
  -- Adaptation d'une séance commencée, pas finie : le prévu suit.
  r := patch_workout_entries(ids.w3, '{"sessionSets":{"e":[{"done":true,"kg":90}]}}');
  r := set_coach_override(ids.w3, '{"blocs":[{"id":"adapte"}],"success_criterion":"critère du jour"}');
  INSERT INTO t_res (name, ok, detail) VALUES ('coach adapte une séance commencée: prévu mis à jour', r.prescribed -> 'blocs' -> 0 ->> 'id' = 'adapte', r.prescribed::text);
  INSERT INTO t_res (name, ok, detail) VALUES ('critère de l''adaptation: gardé avec le prévu', r.prescribed ->> 'success_criterion' = 'critère du jour', r.prescribed::text);
END $$;
RESET ROLE;

-- Le programme change ensuite : le prévu des séances faites ne bouge pas.
UPDATE app_data SET value = '[]'::jsonb WHERE key = 'asp:prog' AND athlete_id = (SELECT athlete FROM t_ids);
UPDATE workout_logs SET notes = 'relu' WHERE id = (SELECT w1 FROM t_ids);
INSERT INTO t_res (name, ok, detail)
SELECT 'programme modifié: le prévu figé ne bouge pas', jsonb_array_length(prescribed -> 'blocs') = 1, '' FROM workout_logs WHERE id = (SELECT w1 FROM t_ids);

SELECT name, ok, left(detail, 160) AS detail FROM t_res ORDER BY ok, n;
