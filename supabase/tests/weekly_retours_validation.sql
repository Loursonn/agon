-- Tests « Bilan de la semaine » validé : RPC set_week_validation.
-- Toujours annulé (ROLLBACK final) : rien ne reste en base.
--
-- Avant application (migration rejouée dans la même transaction, puis annulée) :
--   (echo 'BEGIN;'; cat supabase/migrations/20261207180000_weekly_retours_validation.sql; \
--    sed '/^BEGIN;$/d' supabase/tests/weekly_retours_validation.sql) > /tmp/wv.sql
--   supabase db query --linked -f /tmp/wv.sql
-- Chaque ligne k → v : la valeur attendue est dans le libellé.

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, anon; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, anon;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach_a,
  (SELECT p.id FROM profiles p WHERE p.role IN ('coach','coach_athlete') AND p.id <> a.coach_id AND NOT p.is_admin
     AND NOT EXISTS (SELECT 1 FROM athlete_co_coaches c WHERE c.athlete_id = a.id AND c.co_coach_id = p.id)
     ORDER BY p.created_at LIMIT 1) AS coach_c,
  -- lundi sans retour pour cet athlète
  (SELECT d::date FROM generate_series(date_trunc('week', now())::date - 700, date_trunc('week', now())::date, '7 days') d
     WHERE NOT EXISTS (SELECT 1 FROM weekly_retours w WHERE w.athlete_id = a.id AND w.week_start = d::date)
     ORDER BY d LIMIT 1) AS monday
FROM profiles a
WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id
ORDER BY a.created_at LIMIT 1;
GRANT SELECT ON ids TO authenticated, anon;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND coach_c IS NOT NULL AND monday IS NOT NULL)::text FROM ids;

SET LOCAL ROLE authenticated;

-- ===== Coach référent =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach_a, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'A1 valide sans retour : ligne créée, validée (true)',
  ((set_week_validation(athlete, monday, true)).validated_at IS NOT NULL)::text FROM ids;
INSERT INTO r(k,v) SELECT 'A2 commentaire vide ()', comment FROM weekly_retours WHERE athlete_id=(SELECT athlete FROM ids) AND week_start=(SELECT monday FROM ids);
INSERT INTO r(k,v) SELECT 'A3 validé par le coach (true)', (validated_by = (SELECT coach_a FROM ids))::text FROM weekly_retours WHERE athlete_id=(SELECT athlete FROM ids) AND week_start=(SELECT monday FROM ids);
-- Le retour écrit ensuite (upsert du client) garde la validation
INSERT INTO weekly_retours (athlete_id, coach_id, week_start, comment)
  SELECT athlete, coach_a, monday, 'Bonne semaine' FROM ids
  ON CONFLICT (athlete_id, week_start) DO UPDATE SET comment = EXCLUDED.comment;
INSERT INTO r(k,v) SELECT 'A4 retour écrit, validation gardée (true)', (validated_at IS NOT NULL)::text FROM weekly_retours WHERE athlete_id=(SELECT athlete FROM ids) AND week_start=(SELECT monday FROM ids);
INSERT INTO r(k,v) SELECT 'A5 annule (true)',
  ((set_week_validation(athlete, monday, false)).validated_at IS NULL)::text FROM ids;
INSERT INTO r(k,v) SELECT 'A6 commentaire intact (Bonne semaine)', comment FROM weekly_retours WHERE athlete_id=(SELECT athlete FROM ids) AND week_start=(SELECT monday FROM ids);
DO $$ BEGIN
  PERFORM set_week_validation((SELECT athlete FROM ids), (SELECT monday FROM ids) + 2, true);
  INSERT INTO r(k,v) VALUES ('A7 jour qui n''est pas un lundi', 'ACCEPTÉ (KO)');
EXCEPTION WHEN OTHERS THEN INSERT INTO r(k,v) VALUES ('A7 jour qui n''est pas un lundi', 'refusé (OK)'); END $$;

-- ===== Coach tiers =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach_c, 'role','authenticated')::text FROM ids), true);
DO $$ BEGIN
  PERFORM set_week_validation((SELECT athlete FROM ids), (SELECT monday FROM ids), true);
  INSERT INTO r(k,v) VALUES ('C1 coach tiers valide', 'ACCEPTÉ (KO)');
EXCEPTION WHEN OTHERS THEN INSERT INTO r(k,v) VALUES ('C1 coach tiers valide', 'refusé (OK)'); END $$;

-- ===== Athlète =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
DO $$ BEGIN
  PERFORM set_week_validation((SELECT athlete FROM ids), (SELECT monday FROM ids), true);
  INSERT INTO r(k,v) VALUES ('D1 athlète valide sa semaine', 'ACCEPTÉ (KO)');
EXCEPTION WHEN OTHERS THEN INSERT INTO r(k,v) VALUES ('D1 athlète valide sa semaine', 'refusé (OK)'); END $$;

-- ===== Anonyme =====
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM set_week_validation((SELECT athlete FROM ids), (SELECT monday FROM ids), true);
  INSERT INTO r(k,v) VALUES ('E1 anon', 'ACCEPTÉ (KO)');
EXCEPTION WHEN OTHERS THEN INSERT INTO r(k,v) VALUES ('E1 anon', 'refusé (OK)'); END $$;

RESET ROLE;
SELECT k, v FROM r ORDER BY n;
ROLLBACK;
