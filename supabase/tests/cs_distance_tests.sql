-- Tests de 20261222100000_cs_distance_tests.sql (efforts de VC sur distance fixe). Toujours annulé, données fictives.
--
-- Avant application :
--   (echo 'BEGIN;'; cat supabase/migrations/20261222100000_cs_distance_tests.sql; \
--    sed -e '/^BEGIN;$/d' supabase/tests/cs_distance_tests.sql) > "$TMPDIR/dist.sql"
--   supabase db query --linked -f "$TMPDIR/dist.sql"
-- Après application : supabase db query --linked -f supabase/tests/cs_distance_tests.sql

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
  NULL::uuid AS r3, NULL::uuid AS r6, NULL::uuid AS r12, NULL::uuid AS r6old;
UPDATE t_ids SET coach = (SELECT coach_id FROM profiles WHERE id = t_ids.athlete);
UPDATE t_ids SET other_coach = (SELECT c.id FROM profiles c
    WHERE c.role IN ('coach', 'coach_athlete') AND c.id <> t_ids.coach
      AND NOT EXISTS (SELECT 1 FROM athlete_co_coaches cc WHERE cc.athlete_id = t_ids.athlete AND cc.co_coach_id = c.id)
    ORDER BY c.id LIMIT 1);
GRANT SELECT, UPDATE ON t_ids TO anon, authenticated;

INSERT INTO t_res (name, ok, detail)
SELECT 'fixtures', athlete IS NOT NULL AND coach IS NOT NULL AND other_coach IS NOT NULL, '' FROM t_ids;

INSERT INTO t_res (name, ok, detail)
SELECT 'banque : 4 distances, un sprint non compté dans la VC',
  (SELECT count(*) FROM test_definitions WHERE is_global AND cs_distance_m IN (1000, 1500, 2000, 3000)) = 4
  AND (SELECT cs_distance_m IS NULL AND cs_effort_s IS NULL FROM test_definitions WHERE id = '00000000-0000-0000-0000-0000000000eb'), '';

DELETE FROM athlete_test_results r USING t_ids WHERE r.athlete_id = t_ids.athlete;

-- Un effort : résultat + sa valeur principale (temps ou distance), et la FC moyenne.
CREATE OR REPLACE FUNCTION pg_temp.effort(p_def text, p_day date, p_val numeric, p_hr numeric DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v uuid; d uuid := ('00000000-0000-0000-0000-0000000000' || p_def)::uuid;
BEGIN
  INSERT INTO athlete_test_results (athlete_id, test_definition_id, performed_at)
  SELECT athlete, d, p_day FROM t_ids RETURNING id INTO v;
  INSERT INTO athlete_test_values (result_id, variable_id, value)
  SELECT v, tv.id, p_val FROM test_variables tv WHERE tv.test_definition_id = d AND tv.unit IN ('m', 's') LIMIT 1;
  IF p_hr IS NOT NULL THEN
    INSERT INTO athlete_test_values (result_id, variable_id, value)
    SELECT v, tv.id, p_hr FROM test_variables tv WHERE tv.test_definition_id = d AND tv.key = 'hr_avg';
  END IF;
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.vc() RETURNS performance_logs LANGUAGE sql AS $$
  SELECT p FROM performance_logs p, t_ids WHERE p.athlete_id = t_ids.athlete AND metric_name = 'VC' AND is_active_reference LIMIT 1;
$$;

UPDATE t_ids SET r3 = pg_temp.effort('e7', '2030-01-08', 200, 178);
UPDATE t_ids SET r6 = pg_temp.effort('d9', '2030-01-09', 1750);
INSERT INTO t_res (name, ok, detail)
SELECT '1 000 m en 200 s + 6 min à 1 750 m : VC = 16,88 km/h', abs((pg_temp.vc()).value - 16.88) < 0.01 AND (pg_temp.vc()).date = '2030-01-09', ((pg_temp.vc()).value)::text;
UPDATE t_ids SET r12 = pg_temp.effort('ea', '2030-01-12', 640, 172);
INSERT INTO t_res (name, ok, detail)
SELECT 'le 3 000 m entre aussi : même pente que la régression',
  abs((pg_temp.vc()).value - (SELECT regr_slope(d, t) * 3.6 FROM (VALUES (200::float8, 1000::float8), (360, 1750), (640, 3000)) x(t, d))::numeric) < 0.01, ((pg_temp.vc()).value)::text;
UPDATE t_ids SET r6old = pg_temp.effort('e7', '2030-01-02', 215);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT coach FROM t_ids), 'role', 'authenticated')::text, true);
INSERT INTO t_res (name, ok, detail)
SELECT 'coach : 4 efforts, le vieux 1 000 m écarté', count(*) = 4 AND count(*) FILTER (WHERE used) = 3
  AND bool_and(NOT used) FILTER (WHERE result_id = (SELECT r6old FROM t_ids)), count(*)::text FROM cs_efforts((SELECT athlete FROM t_ids));
INSERT INTO t_res (name, ok, detail)
SELECT 'coach : FC moyennes lues', count(hr_avg) = 2 AND max(hr_avg) = 178, count(hr_avg)::text FROM cs_efforts_hr_avg((SELECT athlete FROM t_ids));
INSERT INTO t_res (name, ok, detail)
SELECT 'coach : décoche un effort sur distance', set_cs_effort_included((SELECT r12 FROM t_ids), false) IS NOT NULL, '';
-- Restent 200 s et 215 s (le 6 min écarté) : durées trop proches, pas de VC.
INSERT INTO t_res (name, ok, detail)
SELECT 'durées trop proches : pas de calcul',
  set_cs_effort_included((SELECT r6old FROM t_ids), true) IS NOT NULL AND set_cs_effort_included((SELECT r6 FROM t_ids), false) IS NULL, '';

SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT other_coach FROM t_ids), 'role', 'authenticated')::text, true);
INSERT INTO t_res (name, ok, detail)
SELECT 'autre coach : ne lit aucune FC moyenne', count(*) = 0, '' FROM cs_efforts_hr_avg((SELECT athlete FROM t_ids));
DO $$ BEGIN
  PERFORM set_cs_effort_included((SELECT r12 FROM t_ids), true);
  INSERT INTO t_res (name, ok, detail) VALUES ('autre coach : ne coche pas', false, 'accepté');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('autre coach : ne coche pas', true, '');
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM * FROM cs_efforts_hr_avg((SELECT athlete FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('anon : rien', false, 'accepté');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('anon : rien', true, '');
END $$;
RESET ROLE;

SELECT n, ok, name, detail FROM t_res ORDER BY n;

ROLLBACK;
