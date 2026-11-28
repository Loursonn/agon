-- Tests du suivi de la femme (migration 20261128170000) : athlète, son coach,
-- coach tiers, autre athlète, anon. Toujours annulé (ROLLBACK final).
--
-- Avant application (sur agon-test) :
--   (echo 'BEGIN;'; cat supabase/migrations/20261128170000_suivi_femme.sql; \
--    sed '/^BEGIN;$/d' supabase/tests/suivi_femme.sql) > /tmp/sf.sql
--   supabase db query --linked -f /tmp/sf.sql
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

-- ===== Athlète : rien tant que le suivi n'est pas activé =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
DO $$ BEGIN
  PERFORM public.cycle_set_day((SELECT athlete FROM ids), CURRENT_DATE, 3::smallint, 2::smallint, ARRAY['cramps']);
  INSERT INTO r(k,v) VALUES ('A1 saisie sans activation (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('A1 saisie sans activation (refus)', 'refus'); END $$;
DO $$ BEGIN
  PERFORM public.set_female_tracking((SELECT athlete FROM ids), true);
  INSERT INTO r(k,v) VALUES ('A2 l''athlète s''active elle-même (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('A2 l''athlète s''active elle-même (refus)', 'refus'); END $$;

-- ===== Coach tiers : ne peut pas activer =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_coach, 'role','authenticated')::text FROM ids), true);
DO $$ BEGIN
  PERFORM public.set_female_tracking((SELECT athlete FROM ids), true);
  INSERT INTO r(k,v) VALUES ('B1 coach tiers active (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('B1 coach tiers active (refus)', 'refus'); END $$;

-- ===== Coach de l'athlète : active =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'C1 coach active (true)', public.set_female_tracking((SELECT athlete FROM ids), true)::text;
DO $$ BEGIN
  INSERT INTO public.cycle_days(athlete_id, day, bleeding) VALUES ((SELECT athlete FROM ids), CURRENT_DATE, 1);
  INSERT INTO r(k,v) VALUES ('C2 écriture directe du coach (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('C2 écriture directe du coach (refus)', 'refus'); END $$;
DO $$ BEGIN
  PERFORM public.cycle_set_day((SELECT athlete FROM ids), CURRENT_DATE, 3::smallint, 2::smallint, NULL);
  INSERT INTO r(k,v) VALUES ('C3 coach saisit à sa place (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('C3 coach saisit à sa place (refus)', 'refus'); END $$;

-- ===== Athlète : saisit, bilan =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'D1 saisie du jour (3)', (public.cycle_set_day((SELECT athlete FROM ids), CURRENT_DATE, 3::smallint, 2::smallint, ARRAY['cramps','cramps','back'])).bleeding::text;
INSERT INTO r(k,v) SELECT 'D2 puces dédoublonnées (back,cramps)', array_to_string(tags, ',') FROM public.cycle_days WHERE athlete_id = (SELECT athlete FROM ids) AND day = CURRENT_DATE;
INSERT INTO r(k,v) SELECT 'D3 rejouée, même ligne (1)', count(*)::text FROM (
  SELECT public.cycle_set_day((SELECT athlete FROM ids), CURRENT_DATE, 3::smallint, 2::smallint, ARRAY['cramps','back'])
) x, public.cycle_days c WHERE c.athlete_id = (SELECT athlete FROM ids);
DO $$ BEGIN
  PERFORM public.cycle_set_day((SELECT athlete FROM ids), CURRENT_DATE, 3::smallint, 2::smallint, ARRAY['autre']);
  INSERT INTO r(k,v) VALUES ('D4 puce inconnue (refus)', 'acceptée');
EXCEPTION WHEN check_violation THEN INSERT INTO r(k,v) VALUES ('D4 puce inconnue (refus)', 'refus'); END $$;
DO $$ BEGIN
  PERFORM public.cycle_set_day((SELECT other_athlete FROM ids), CURRENT_DATE, 1::smallint, NULL, NULL);
  INSERT INTO r(k,v) VALUES ('D5 saisie pour une autre (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('D5 saisie pour une autre (refus)', 'refus'); END $$;
INSERT INTO r(k,v) SELECT 'D6 bilan enregistré (regular)', (public.female_intake_save((SELECT athlete FROM ids),
  '{"hormonal":false,"regularity":"regular","last_period_start":"2026-11-26","usual_cycle_days":29,"urinary_leaks":"sometimes"}'::jsonb)).regularity;
DO $$ BEGIN
  PERFORM public.female_intake_save((SELECT athlete FROM ids), '{"hormonal":false,"regularity":"souvent"}'::jsonb);
  INSERT INTO r(k,v) VALUES ('D7 bilan hors liste (refus)', 'accepté');
EXCEPTION WHEN check_violation THEN INSERT INTO r(k,v) VALUES ('D7 bilan hors liste (refus)', 'refus'); END $$;
INSERT INTO r(k,v) SELECT 'D8 elle lit son suivi (1)', count(*)::text FROM public.female_tracking;
INSERT INTO r(k,v) SELECT 'D9 elle ne lit pas les « C''est fait » (0)', count(*)::text FROM public.female_alert_acks;
DO $$ BEGIN
  PERFORM public.female_alert_ack((SELECT athlete FROM ids), 'leak', '2026-11');
  INSERT INTO r(k,v) VALUES ('D10 elle marque une alerte (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('D10 elle marque une alerte (refus)', 'refus'); END $$;

-- ===== Coach : lit, marque =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'E1 coach lit la saisie (1)', count(*)::text FROM public.cycle_days WHERE athlete_id = (SELECT athlete FROM ids);
INSERT INTO r(k,v) SELECT 'E2 coach lit le bilan (1)', count(*)::text FROM public.female_intakes WHERE athlete_id = (SELECT athlete FROM ids);
INSERT INTO r(k,v) SELECT 'E3 coach marque (true)', public.female_alert_ack((SELECT athlete FROM ids), 'leak', '2026-11')::text;
SELECT public.female_alert_ack((SELECT athlete FROM ids), 'leak', '2026-11');
INSERT INTO r(k,v) SELECT 'E4 un seul « C''est fait » (1)', count(*)::text FROM public.female_alert_acks WHERE athlete_id = (SELECT athlete FROM ids);

-- ===== Coach tiers et autre athlète : rien =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'F1 coach tiers : saisies (0)', count(*)::text FROM public.cycle_days WHERE athlete_id = (SELECT athlete FROM ids);
INSERT INTO r(k,v) SELECT 'F2 coach tiers : bilan (0)', count(*)::text FROM public.female_intakes WHERE athlete_id = (SELECT athlete FROM ids);
INSERT INTO r(k,v) SELECT 'F3 coach tiers : alertes (0)', count(*)::text FROM public.female_alert_acks WHERE athlete_id = (SELECT athlete FROM ids);
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'F4 autre athlète : saisies (0)', count(*)::text FROM public.cycle_days WHERE athlete_id = (SELECT athlete FROM ids);
INSERT INTO r(k,v) SELECT 'F5 autre athlète : suivi (0)', count(*)::text FROM public.female_tracking WHERE athlete_id = (SELECT athlete FROM ids);

-- ===== Vide = ligne effacée =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
SELECT public.cycle_set_day((SELECT athlete FROM ids), CURRENT_DATE, NULL, NULL, NULL);
INSERT INTO r(k,v) SELECT 'G1 tout vide efface la ligne (0)', count(*)::text FROM public.cycle_days WHERE athlete_id = (SELECT athlete FROM ids);

-- ===== anon =====
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM count(*) FROM public.cycle_days;
  INSERT INTO r(k,v) VALUES ('H1 anon lit (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('H1 anon lit (refus)', 'refus'); END $$;

RESET ROLE;
SELECT k, v FROM r ORDER BY n;
ROLLBACK;
