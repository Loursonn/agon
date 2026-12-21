-- Tests de 20261221160000_cs_effort_decisions.sql (efforts détectés, décision du coach).
-- Toujours annulé (ROLLBACK final). Chaque ligne k → v : la valeur attendue est dans le libellé.
--
-- Avant application (sur agon-test) :
--   (echo 'BEGIN;'; cat supabase/migrations/20261221160000_cs_effort_decisions.sql; \
--    sed '/^BEGIN;$/d' supabase/tests/cs_effort_decisions.sql) > "$TMPDIR/csd.sql"
--   supabase db query --linked -f "$TMPDIR/csd.sql"

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, anon; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, anon;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach,
  (SELECT p.id FROM profiles p WHERE p.role IN ('coach','coach_athlete') AND p.id <> a.coach_id AND NOT p.is_admin
     AND NOT EXISTS (SELECT 1 FROM athlete_co_coaches cc WHERE cc.athlete_id = a.id AND cc.co_coach_id = p.id)
     ORDER BY p.created_at LIMIT 1) AS other_coach,
  NULL::uuid AS act
FROM profiles a
WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id AND NOT coalesce(a.is_pending, false)
ORDER BY a.created_at LIMIT 1;
GRANT SELECT, UPDATE ON ids TO authenticated, anon;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND other_coach IS NOT NULL)::text FROM ids;

WITH a AS (
  INSERT INTO provider_activities (athlete_id, source, external_id, started_at, local_date, sport, duration_s)
  SELECT athlete, 'file_import', 'test-csd-1', '2031-03-04T17:30:00Z', '2031-03-04', 'running', 2400 FROM ids
  RETURNING id)
UPDATE ids SET act = (SELECT id FROM a);

SET LOCAL ROLE authenticated;

-- ===== Coach référent : refuse un effort, puis en compte un autre =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO cs_effort_decisions (athlete_id, activity_id, duration_s, decision, decided_by)
  SELECT athlete, act, 180, 'ignored', coach FROM ids;
INSERT INTO r(k,v) SELECT 'A1 le coach enregistre un refus (1)', count(*)::text FROM cs_effort_decisions;
DO $$ BEGIN
  INSERT INTO cs_effort_decisions (athlete_id, activity_id, duration_s, decision) SELECT athlete, act, 180, 'counted' FROM ids;
  INSERT INTO r(k,v) VALUES ('A2 doublon (activité, durée) (refus)', 'accepté');
EXCEPTION WHEN unique_violation THEN INSERT INTO r(k,v) VALUES ('A2 doublon (activité, durée) (refus)', 'refus'); END $$;
DO $$ BEGIN
  INSERT INTO cs_effort_decisions (athlete_id, activity_id, duration_s, decision) SELECT athlete, act, 360, 'peut-etre' FROM ids;
  INSERT INTO r(k,v) VALUES ('A3 décision inconnue (refus)', 'accepté');
EXCEPTION WHEN check_violation THEN INSERT INTO r(k,v) VALUES ('A3 décision inconnue (refus)', 'refus'); END $$;
UPDATE cs_effort_decisions SET decision = 'counted' WHERE duration_s = 180;
INSERT INTO r(k,v) SELECT 'A4 refus changé en compté (counted)', decision FROM cs_effort_decisions WHERE duration_s = 180;

-- ===== Autre coach (sans lien) : ne voit rien, n'écrit rien =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'B1 autre coach ne voit rien (0)', count(*)::text FROM cs_effort_decisions;
DO $$ BEGIN
  INSERT INTO cs_effort_decisions (athlete_id, activity_id, duration_s, decision) SELECT athlete, act, 720, 'ignored' FROM ids;
  INSERT INTO r(k,v) VALUES ('B2 autre coach écrit (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('B2 autre coach écrit (refus)', 'refus'); END $$;
DELETE FROM cs_effort_decisions;
RESET ROLE;
INSERT INTO r(k,v) SELECT 'B3 autre coach ne supprime rien (1)', count(*)::text FROM cs_effort_decisions;
SET LOCAL ROLE authenticated;

-- ===== Athlète : aucune lecture ni écriture =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'C1 l''athlète ne voit rien (0)', count(*)::text FROM cs_effort_decisions;
DO $$ BEGIN
  INSERT INTO cs_effort_decisions (athlete_id, activity_id, duration_s, decision) SELECT athlete, act, 720, 'ignored' FROM ids;
  INSERT INTO r(k,v) VALUES ('C2 l''athlète écrit (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('C2 l''athlète écrit (refus)', 'refus'); END $$;

-- ===== Anonyme =====
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM count(*) FROM cs_effort_decisions;
  INSERT INTO r(k,v) VALUES ('D1 anonyme lit (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('D1 anonyme lit (refus)', 'refus'); END $$;
RESET ROLE;

-- ===== Suppression de l'activité : la décision part avec =====
DELETE FROM provider_activities WHERE id = (SELECT act FROM ids);
INSERT INTO r(k,v) SELECT 'E1 décision supprimée avec l''activité (0)', count(*)::text FROM cs_effort_decisions;

SELECT k, v FROM r ORDER BY n;
ROLLBACK;
