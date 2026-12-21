-- Tests de 20261221163000_cs_hr_max_tests.sql (FC max des tests VC). Toujours annulé, données fictives.
--
-- Avant application :
--   (echo 'BEGIN;'; cat supabase/migrations/20261221163000_cs_hr_max_tests.sql; \
--    sed -e '/^BEGIN;$/d' supabase/tests/cs_hr_max_tests.sql) > "$TMPDIR/hr.sql"
--   supabase db query --linked -f "$TMPDIR/hr.sql"
-- Après application : supabase db query --linked -f supabase/tests/cs_hr_max_tests.sql
-- (nécessite la migration 20261214120000 déjà appliquée)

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
  NULL::uuid AS coach, NULL::uuid AS other_coach, NULL::uuid AS r3;
UPDATE t_ids SET coach = (SELECT coach_id FROM profiles WHERE id = t_ids.athlete);
UPDATE t_ids SET other_coach = (SELECT c.id FROM profiles c
    WHERE c.role IN ('coach', 'coach_athlete') AND c.id <> t_ids.coach
      AND NOT EXISTS (SELECT 1 FROM athlete_co_coaches cc WHERE cc.athlete_id = t_ids.athlete AND cc.co_coach_id = c.id)
    ORDER BY c.id LIMIT 1);
GRANT SELECT, UPDATE ON t_ids TO anon, authenticated;

INSERT INTO t_res (name, ok, detail)
SELECT 'fixtures', athlete IS NOT NULL AND coach IS NOT NULL AND other_coach IS NOT NULL, '' FROM t_ids;

-- Un 3 min : distance 900 m, FC max 187.
INSERT INTO athlete_test_results (athlete_id, test_definition_id, performed_at)
SELECT athlete, '00000000-0000-0000-0000-0000000000e6', '2030-01-08' FROM t_ids;
UPDATE t_ids SET r3 = (SELECT id FROM athlete_test_results WHERE athlete_id = t_ids.athlete AND performed_at = '2030-01-08'
                        AND test_definition_id = '00000000-0000-0000-0000-0000000000e6');
INSERT INTO athlete_test_values (result_id, variable_id, value)
SELECT r3, '5e3c0a51-7c1e-4f0e-9a3e-1b7c0e6a3001', 900 FROM t_ids;
INSERT INTO athlete_test_values (result_id, variable_id, value)
SELECT r3, '5e3c0a51-7c1e-4f0e-9a3e-1b7c0e6a3003', 187 FROM t_ids;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT coach FROM t_ids), 'role', 'authenticated')::text, true);
INSERT INTO t_res (name, ok, detail)
SELECT 'coach : lit la FC max de l''effort', count(*) = 1 AND max(hr_max) = 187, max(hr_max)::text
  FROM cs_efforts_hr((SELECT athlete FROM t_ids)) WHERE result_id = (SELECT r3 FROM t_ids);
SELECT apply_cs_hr_max((SELECT athlete FROM t_ids), 187);
INSERT INTO t_res (name, ok, detail)
SELECT 'coach : FCmax devient la référence active (profil VC)',
  count(*) = 1 AND bool_and(value = 187 AND notes = 'profil VC' AND coach_validated), ''
  FROM performance_logs p WHERE p.athlete_id = (SELECT athlete FROM t_ids) AND metric_name = 'FCmax' AND is_active_reference;
DO $$ BEGIN
  PERFORM apply_cs_hr_max((SELECT athlete FROM t_ids), 400);
  INSERT INTO t_res (name, ok, detail) VALUES ('valeur absurde refusée', false, 'accepté');
EXCEPTION WHEN invalid_parameter_value THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('valeur absurde refusée', true, '');
END $$;

SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT other_coach FROM t_ids), 'role', 'authenticated')::text, true);
INSERT INTO t_res (name, ok, detail)
SELECT 'autre coach : ne lit rien', count(*) = 0, '' FROM cs_efforts_hr((SELECT athlete FROM t_ids));
DO $$ BEGIN
  PERFORM apply_cs_hr_max((SELECT athlete FROM t_ids), 190);
  INSERT INTO t_res (name, ok, detail) VALUES ('autre coach : n''écrit pas', false, 'accepté');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('autre coach : n''écrit pas', true, '');
END $$;

SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT athlete FROM t_ids), 'role', 'authenticated')::text, true);
INSERT INTO t_res (name, ok, detail)
SELECT 'athlète : lit ses efforts', count(*) >= 1, '' FROM cs_efforts_hr((SELECT athlete FROM t_ids));
DO $$ BEGIN
  PERFORM apply_cs_hr_max((SELECT athlete FROM t_ids), 190);
  INSERT INTO t_res (name, ok, detail) VALUES ('athlète : ne fixe pas sa FC max par ce chemin', false, 'accepté');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('athlète : ne fixe pas sa FC max par ce chemin', true, '');
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM * FROM cs_efforts_hr((SELECT athlete FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('anon : rien', false, 'accepté');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('anon : rien', true, '');
END $$;
RESET ROLE;

SELECT n, ok, name, detail FROM t_res ORDER BY n;

ROLLBACK;
