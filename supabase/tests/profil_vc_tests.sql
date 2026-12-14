-- Tests de 20261214120000_profil_vc_tests.sql (profil de vitesse critique rempli par les tests).
-- Toujours annulé. Données fictives uniquement (dates en 2030, jamais lues ailleurs).
--
-- Avant application :
--   (echo 'BEGIN;'; cat supabase/migrations/20261214120000_profil_vc_tests.sql; \
--    sed -e '/^BEGIN;$/d' supabase/tests/profil_vc_tests.sql) > "$TMPDIR/vc.sql"
--   supabase db query --linked -f "$TMPDIR/vc.sql"
-- Après application : supabase db query --linked -f supabase/tests/profil_vc_tests.sql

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
SELECT 'banque : 3 / 6 / 12 min et Demi-Cooper marqués',
  (SELECT count(*) FROM test_definitions WHERE cs_effort_s IS NOT NULL AND is_global) >= 4
  AND (SELECT cs_effort_s FROM test_definitions WHERE id = '00000000-0000-0000-0000-0000000000e6') = 180, '';

-- Un effort : résultat + distance (comme le fait sync_test_session_to_results).
CREATE TEMP TABLE t_eff ON COMMIT DROP AS SELECT NULL::uuid AS id LIMIT 0;
CREATE OR REPLACE FUNCTION pg_temp.effort(p_def uuid, p_day date, p_dist numeric) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v uuid;
BEGIN
  INSERT INTO athlete_test_results (athlete_id, test_definition_id, performed_at)
  SELECT athlete, p_def, p_day FROM t_ids RETURNING id INTO v;
  INSERT INTO athlete_test_values (result_id, variable_id, value)
  SELECT v, tv.id, p_dist FROM test_variables tv WHERE tv.test_definition_id = p_def AND tv.unit = 'm' LIMIT 1;
  RETURN v;
END $$;

-- 3' + 12' le 8, puis 6' le 12 (et un vieux 6').
UPDATE t_ids SET r6old = pg_temp.effort('00000000-0000-0000-0000-0000000000d9', '2030-01-02', 1500);
UPDATE t_ids SET r3 = pg_temp.effort('00000000-0000-0000-0000-0000000000e6', '2030-01-08', 900);

INSERT INTO t_res (name, ok, detail)
SELECT 'un 3 min + un vieux 6 min : profil sur 2 durées',
  (SELECT value FROM performance_logs p, t_ids WHERE p.athlete_id = t_ids.athlete AND metric_name = 'VC' AND is_active_reference) IS NOT NULL, '';

UPDATE t_ids SET r12 = pg_temp.effort('00000000-0000-0000-0000-0000000000d3', '2030-01-08', 3000);
UPDATE t_ids SET r6 = pg_temp.effort('00000000-0000-0000-0000-0000000000d9', '2030-01-12', 1650);

INSERT INTO t_res (name, ok, detail)
SELECT 'VC = 13,93 km/h (3 / 6 / 12 min, le vieux 6 min écarté)',
  abs(value - 13.93) < 0.01 AND date = '2030-01-12' AND notes = 'profil VC', value::text
  FROM performance_logs p, t_ids WHERE p.athlete_id = t_ids.athlete AND metric_name = 'VC' AND is_active_reference;
INSERT INTO t_res (name, ok, detail)
SELECT 'facteur d''endurance 0,868 et seuil 1 = VC × 0,82',
  abs((SELECT value FROM performance_logs p WHERE p.athlete_id = t_ids.athlete AND metric_name = 'Facteur d''endurance' AND is_active_reference) - 0.868) < 0.001
  AND abs((SELECT value FROM performance_logs p WHERE p.athlete_id = t_ids.athlete AND metric_name = 'Vitesse seuil 1' AND is_active_reference) - 11.42) < 0.01, ''
  FROM t_ids;
INSERT INTO t_res (name, ok, detail)
SELECT 'une seule VC active, pas de doublon du même jour',
  (SELECT count(*) FROM performance_logs p WHERE p.athlete_id = t_ids.athlete AND metric_name = 'VC' AND is_active_reference) = 1
  AND (SELECT count(*) FROM performance_logs p WHERE p.athlete_id = t_ids.athlete AND metric_name = 'VC' AND date = '2030-01-12') = 1, ''
  FROM t_ids;
INSERT INTO t_res (name, ok, detail)
SELECT 'le 6 min donne la VMA (distance ÷ 100)',
  (SELECT value FROM performance_logs p WHERE p.athlete_id = t_ids.athlete AND metric_name = 'VMA' AND is_active_reference) = 16.5, ''
  FROM t_ids;

-- ---------- Rôles ----------

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT athlete FROM t_ids), 'role', 'authenticated')::text, true);
INSERT INTO t_res (name, ok, detail)
SELECT 'athlète : voit ses 4 efforts, 3 retenus', count(*) = 4 AND count(*) FILTER (WHERE used) = 3, count(*)::text
  FROM cs_efforts((SELECT athlete FROM t_ids));
DO $$ BEGIN
  PERFORM set_cs_effort_included((SELECT r6 FROM t_ids), false);
  INSERT INTO t_res (name, ok, detail) VALUES ('athlète : ne coche pas', false, 'accepté');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('athlète : ne coche pas', true, '');
END $$;
DO $$ BEGIN
  PERFORM recompute_cs_profile((SELECT athlete FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('recompute_cs_profile fermé au client', false, 'accepté');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('recompute_cs_profile fermé au client', true, '');
END $$;

SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT other_coach FROM t_ids), 'role', 'authenticated')::text, true);
INSERT INTO t_res (name, ok, detail)
SELECT 'autre coach : ne voit rien', count(*) = 0, '' FROM cs_efforts((SELECT athlete FROM t_ids));
DO $$ BEGIN
  PERFORM set_cs_effort_included((SELECT r6 FROM t_ids), false);
  INSERT INTO t_res (name, ok, detail) VALUES ('autre coach : ne coche pas', false, 'accepté');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('autre coach : ne coche pas', true, '');
END $$;

SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT coach FROM t_ids), 'role', 'authenticated')::text, true);
INSERT INTO t_res (name, ok, detail)
SELECT 'coach : voit les efforts', count(*) = 4, '' FROM cs_efforts((SELECT athlete FROM t_ids));
-- Le coach écarte le 6' récent et reprend le vieux : VC sur 3' / 6' (1500) / 12'.
INSERT INTO t_res (name, ok, detail)
SELECT 'coach : décoche le 6 min récent, coche le vieux',
  (set_cs_effort_included((SELECT r6 FROM t_ids), false)) IS NOT NULL
  AND abs(((set_cs_effort_included((SELECT r6old FROM t_ids), true)) ->> 'cs_kmh')::numeric
          - (SELECT regr_slope(d, t) * 3.6 FROM (VALUES (180::float8, 900::float8), (360, 1500), (720, 3000)) x(t, d))::numeric) < 0.001, '';
INSERT INTO t_res (name, ok, detail)
SELECT 'coach : la VC du profil suit son choix',
  abs(value - (SELECT round((regr_slope(d, t) * 3.6)::numeric, 2) FROM (VALUES (180::float8, 900::float8), (360, 1500), (720, 3000)) x(t, d))) < 0.001, value::text
  FROM performance_logs p WHERE p.athlete_id = (SELECT athlete FROM t_ids) AND metric_name = 'VC' AND is_active_reference;

RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM * FROM cs_efforts((SELECT athlete FROM t_ids));
  INSERT INTO t_res (name, ok, detail) VALUES ('anon : rien', false, 'accepté');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO t_res (name, ok, detail) VALUES ('anon : rien', true, '');
END $$;
RESET ROLE;

SELECT n, CASE WHEN ok THEN 'OK' ELSE 'ÉCHEC' END AS r, name, detail FROM t_res ORDER BY n;

ROLLBACK;
