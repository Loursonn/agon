-- Tests de 20261229111500_bilan_shares.sql (bilan partagé, chiffres figés).
-- Toujours annulé (ROLLBACK final). Chaque ligne k → v : la valeur attendue est dans le libellé.
--
-- Avant application (sur agon-test) :
--   (echo 'BEGIN;'; cat supabase/migrations/20261229111500_bilan_shares.sql; \
--    sed '/^BEGIN;$/d' supabase/tests/bilan_shares.sql) > "$TMPDIR/bs.sql"
--   supabase db query --linked -f "$TMPDIR/bs.sql"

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
WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id AND NOT coalesce(a.is_pending, false)
ORDER BY a.created_at LIMIT 1;
GRANT SELECT ON ids TO authenticated, anon;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND other_coach IS NOT NULL AND other_athlete IS NOT NULL)::text FROM ids;

SET LOCAL ROLE authenticated;

-- ===== Coach référent : partage, partage à nouveau, refus =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO bilan_shares (athlete_id, from_day, to_day, payload, payload_declared, message)
  SELECT athlete, '2031-03-01', '2031-03-28', '{"km": 96}', '{"km": 40}', 'Bravo' FROM ids;
INSERT INTO bilan_shares (athlete_id, from_day, to_day, payload, payload_declared)
  SELECT athlete, '2031-05-01', '2031-05-28', '{"km": 80}', '{"km": 30}' FROM ids;
INSERT INTO r(k,v) SELECT 'A1 le coach partage deux bilans (2)', count(*)::text FROM bilan_shares WHERE from_day >= '2031-01-01';
DO $$ BEGIN
  INSERT INTO bilan_shares (athlete_id, from_day, to_day, payload) SELECT athlete, '2031-03-01', '2031-03-28', '{}' FROM ids;
  INSERT INTO r(k,v) VALUES ('A2 même période en double (refus)', 'accepté');
EXCEPTION WHEN unique_violation THEN INSERT INTO r(k,v) VALUES ('A2 même période en double (refus)', 'refus'); END $$;
DO $$ BEGIN
  INSERT INTO bilan_shares (athlete_id, from_day, to_day, payload) SELECT athlete, '2031-01-01', '2031-04-01', '{}' FROM ids;
  INSERT INTO r(k,v) VALUES ('A3 plus de 90 jours (refus)', 'accepté');
EXCEPTION WHEN check_violation THEN INSERT INTO r(k,v) VALUES ('A3 plus de 90 jours (refus)', 'refus'); END $$;
DO $$ BEGIN
  INSERT INTO bilan_shares (athlete_id, from_day, to_day, payload, shared_by) SELECT athlete, '2031-07-01', '2031-07-28', '{}', other_coach FROM ids;
  INSERT INTO r(k,v) VALUES ('A4 au nom d''un autre coach (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('A4 au nom d''un autre coach (refus)', 'refus'); END $$;
SELECT public.mark_bilan_share_seen(id) FROM bilan_shares WHERE from_day = '2031-03-01';
INSERT INTO r(k,v) SELECT 'A5 le coach ne marque pas « lu » à la place de l''athlète (0)', count(seen_at)::text FROM bilan_shares WHERE from_day >= '2031-01-01';

-- ===== Autre coach : ne voit rien, ne partage pas =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'B1 autre coach ne voit rien (0)', count(*)::text FROM bilan_shares WHERE from_day >= '2031-01-01';
DO $$ BEGIN
  INSERT INTO bilan_shares (athlete_id, from_day, to_day, payload) SELECT athlete, '2031-08-01', '2031-08-28', '{}' FROM ids;
  INSERT INTO r(k,v) VALUES ('B2 autre coach ne partage pas (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('B2 autre coach ne partage pas (refus)', 'refus'); END $$;

-- ===== Athlète : lit, marque lu, ne modifie pas =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'C1 l''athlète lit les siens (2)', count(*)::text FROM bilan_shares WHERE from_day >= '2031-01-01';
SELECT public.mark_bilan_share_seen(id) FROM bilan_shares WHERE from_day = '2031-03-01';
INSERT INTO r(k,v) SELECT 'C2 il en marque un « lu » (1)', count(seen_at)::text FROM bilan_shares WHERE from_day >= '2031-01-01';
UPDATE bilan_shares SET message = 'pirate' WHERE from_day >= '2031-01-01';
DELETE FROM bilan_shares WHERE from_day >= '2031-01-01';
INSERT INTO r(k,v) SELECT 'C3 il ne modifie ni ne supprime (2 0)', count(*)::text || ' ' || count(*) FILTER (WHERE message = 'pirate')::text FROM bilan_shares WHERE from_day >= '2031-01-01';
DO $$ BEGIN
  INSERT INTO bilan_shares (athlete_id, from_day, to_day, payload) SELECT athlete, '2031-09-01', '2031-09-28', '{}' FROM ids;
  INSERT INTO r(k,v) VALUES ('C4 il ne s''en crée pas (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('C4 il ne s''en crée pas (refus)', 'refus'); END $$;

-- ===== Autre athlète, anon =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'D1 autre athlète ne voit rien (0)', count(*)::text FROM bilan_shares WHERE from_day >= '2031-01-01';
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM 1 FROM bilan_shares;
  INSERT INTO r(k,v) VALUES ('D2 anon (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('D2 anon (refus)', 'refus'); END $$;

-- ===== Montre effacée : la version sans montre prend la place =====
RESET ROLE;
INSERT INTO provider_activities (athlete_id, source, external_id, started_at, local_date, sport, duration_s)
  SELECT athlete, 'file_import', 'test-bs-1', '2031-03-10T17:30:00Z', '2031-03-10', 'running', 2400 FROM ids;
DELETE FROM provider_activities WHERE external_id = 'test-bs-1';
INSERT INTO r(k,v) SELECT 'E1 période touchée : valeurs déclarées seulement (40 true)', concat_ws(' ', payload->>'km', (payload_declared IS NULL)::text) FROM bilan_shares WHERE from_day = '2031-03-01';
INSERT INTO r(k,v) SELECT 'E2 autre période : inchangée (80 false)', concat_ws(' ', payload->>'km', (payload_declared IS NULL)::text) FROM bilan_shares WHERE from_day = '2031-05-01';

SELECT k, v FROM r ORDER BY n;
ROLLBACK;
