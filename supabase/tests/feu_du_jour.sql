-- Tests du feu enregistré (migration 20261129143000) : athlète, son coach,
-- coach tiers, autre athlète. Toujours annulé (ROLLBACK final).
--
-- Avant application (sur agon-test) :
--   (echo 'BEGIN;'; cat supabase/migrations/20261129143000_feu_du_jour.sql; \
--    sed '/^BEGIN;$/d' supabase/tests/feu_du_jour.sql) > /tmp/fdj.sql
--   supabase db query --linked -f /tmp/fdj.sql
-- Chaque ligne k → v : la valeur attendue est dans le libellé.

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, anon; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, anon;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach,
  (SELECT p.id FROM profiles p WHERE p.role IN ('coach','coach_athlete') AND p.id <> a.coach_id AND NOT p.is_admin
     AND NOT EXISTS (SELECT 1 FROM athlete_co_coaches cc WHERE cc.athlete_id = a.id AND cc.co_coach_id = p.id)
     ORDER BY p.created_at LIMIT 1) AS other_coach,
  (SELECT o.id FROM profiles o WHERE o.role = 'athlete' AND o.id <> a.id ORDER BY o.created_at LIMIT 1) AS other_athlete
FROM profiles a
WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id
ORDER BY a.created_at LIMIT 1;
GRANT SELECT ON ids TO authenticated, anon;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND other_coach IS NOT NULL AND other_athlete IS NOT NULL)::text FROM ids;

SET LOCAL ROLE authenticated;

-- ===== Athlète : enregistre son feu, le relit =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
SELECT public.wellness_light_save((SELECT athlete FROM ids), CURRENT_DATE, 'orange', 'Un signal ce matin.', 't');
INSERT INTO r(k,v) SELECT 'A1 athlète relit son feu (orange)', light FROM wellness_lights WHERE athlete_id = (SELECT athlete FROM ids) AND day = CURRENT_DATE;
DO $$ BEGIN
  INSERT INTO public.wellness_lights(athlete_id, day, light, sentence, version) VALUES ((SELECT athlete FROM ids), CURRENT_DATE - 1, 'green', 'x', 't');
  INSERT INTO r(k,v) VALUES ('A2 écriture directe (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('A2 écriture directe (refus)', 'refus'); END $$;
DO $$ BEGIN
  PERFORM public.wellness_light_save((SELECT athlete FROM ids), CURRENT_DATE + 5, 'green', 'x', 't');
  INSERT INTO r(k,v) VALUES ('A3 jour futur (refus)', 'acceptée');
EXCEPTION WHEN invalid_parameter_value THEN INSERT INTO r(k,v) VALUES ('A3 jour futur (refus)', 'refus'); END $$;
DO $$ BEGIN
  PERFORM public.wellness_light_save((SELECT athlete FROM ids), CURRENT_DATE, 'bleu', 'x', 't');
  INSERT INTO r(k,v) VALUES ('A4 couleur inconnue (refus)', 'acceptée');
EXCEPTION WHEN check_violation THEN INSERT INTO r(k,v) VALUES ('A4 couleur inconnue (refus)', 'refus'); END $$;

-- ===== Autre athlète : ni lecture ni écriture =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'B1 autre athlète lit (0)', count(*)::text FROM wellness_lights WHERE athlete_id = (SELECT athlete FROM ids);
DO $$ BEGIN
  PERFORM public.wellness_light_save((SELECT athlete FROM ids), CURRENT_DATE, 'red', 'x', 't');
  INSERT INTO r(k,v) VALUES ('B2 autre athlète écrit (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('B2 autre athlète écrit (refus)', 'refus'); END $$;

-- ===== Coach tiers =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'C1 coach tiers lit (0)', count(*)::text FROM wellness_lights WHERE athlete_id = (SELECT athlete FROM ids);
DO $$ BEGIN
  PERFORM public.wellness_light_save((SELECT athlete FROM ids), CURRENT_DATE, 'red', 'x', 't');
  INSERT INTO r(k,v) VALUES ('C2 coach tiers écrit (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('C2 coach tiers écrit (refus)', 'refus'); END $$;

-- ===== Son coach : lit, met à jour =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'D1 coach lit (1)', count(*)::text FROM wellness_lights WHERE athlete_id = (SELECT athlete FROM ids);
SELECT public.wellness_light_save((SELECT athlete FROM ids), CURRENT_DATE, 'red', 'Charge en hausse.', 't');
INSERT INTO r(k,v) SELECT 'D2 coach met à jour (red)', light FROM wellness_lights WHERE athlete_id = (SELECT athlete FROM ids) AND day = CURRENT_DATE;

RESET ROLE;
SELECT k, v FROM r ORDER BY n;
ROLLBACK;
