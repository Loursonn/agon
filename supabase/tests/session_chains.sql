-- Tests des séances enchaînées (migration 20261213180000) : coach, athlète,
-- coach tiers, autre athlète. Toujours annulé (ROLLBACK final).
-- Sur agon-test : supabase db query --linked -f supabase/tests/session_chains.sql
-- Chaque ligne k → v : la valeur attendue est dans le libellé.

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, anon; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, anon;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach, DATE '2030-01-07' AS d1, DATE '2030-01-08' AS d2,
  (SELECT p.id FROM profiles p WHERE p.role IN ('coach','coach_athlete') AND p.id <> a.coach_id AND NOT p.is_admin
     AND NOT EXISTS (SELECT 1 FROM athlete_co_coaches cc WHERE cc.athlete_id = a.id AND cc.co_coach_id = p.id)
     ORDER BY p.created_at LIMIT 1) AS other_coach,
  (SELECT o.id FROM profiles o WHERE o.role = 'athlete' AND o.id <> a.id ORDER BY o.created_at LIMIT 1) AS other_athlete,
  (SELECT s.id FROM energy_sessions s ORDER BY s.created_at LIMIT 1) AS energy_session
FROM profiles a
WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id
ORDER BY a.created_at LIMIT 1;
ALTER TABLE ids ADD COLUMN e1 uuid, ADD COLUMN e2 uuid;
INSERT INTO energy_session_assignments (athlete_id, coach_id, energy_session_id, scheduled_date)
  SELECT athlete, coach, energy_session, d1 FROM ids;
UPDATE ids SET e1 = (SELECT a.id FROM energy_session_assignments a, ids i WHERE a.athlete_id = i.athlete AND a.scheduled_date = i.d1 ORDER BY a.created_at DESC LIMIT 1);
INSERT INTO energy_session_assignments (athlete_id, coach_id, energy_session_id, scheduled_date)
  SELECT athlete, coach, energy_session, d1 FROM ids;
UPDATE ids SET e2 = (SELECT a.id FROM energy_session_assignments a, ids i WHERE a.athlete_id = i.athlete AND a.scheduled_date = i.d1 AND a.id <> i.e1 ORDER BY a.created_at DESC LIMIT 1);
GRANT SELECT ON ids TO authenticated, anon;
CREATE TEMP TABLE c(id uuid) ON COMMIT DROP; GRANT ALL ON c TO authenticated;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND other_coach IS NOT NULL AND other_athlete IS NOT NULL AND e1 IS NOT NULL AND e2 IS NOT NULL)::text FROM ids;

SET LOCAL ROLE authenticated;

-- ===== Coach : crée, relit, refus des entrées invalides =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO c SELECT (public.set_session_chain(athlete, d1, jsonb_build_array(
  jsonb_build_object('kind','workout','sessionId','plio-test','warmup',true,'restBeforeMin',9),
  jsonb_build_object('kind','energy','assignmentId',e1,'warmup',true,'restBeforeMin',5)))).id FROM ids;
INSERT INTO r(k,v) SELECT 'C1 coach relit (1)', count(*)::text FROM session_chains WHERE athlete_id = (SELECT athlete FROM ids);
INSERT INTO r(k,v) SELECT 'C2 normalisé : échauffement 1er seul, récup 2e seule (true false - 5)',
  concat_ws(' ', items->0->>'warmup', items->1->>'warmup', coalesce(items->0->>'restBeforeMin','-'), items->1->>'restBeforeMin')
  FROM session_chains WHERE id = (SELECT id FROM c);
DO $$ BEGIN
  PERFORM public.set_session_chain((SELECT athlete FROM ids), (SELECT d2 FROM ids), jsonb_build_array(
    jsonb_build_object('kind','workout','sessionId','a'), jsonb_build_object('kind','energy','assignmentId',(SELECT e1 FROM ids))));
  INSERT INTO r(k,v) VALUES ('C3 énergie d''un autre jour (refus)', 'acceptée');
EXCEPTION WHEN invalid_parameter_value THEN INSERT INTO r(k,v) VALUES ('C3 énergie d''un autre jour (refus)', 'refus'); END $$;
DO $$ BEGIN
  PERFORM public.set_session_chain((SELECT athlete FROM ids), (SELECT d1 FROM ids), jsonb_build_array(jsonb_build_object('kind','workout','sessionId','a')));
  INSERT INTO r(k,v) VALUES ('C4 une seule séance (refus)', 'acceptée');
EXCEPTION WHEN invalid_parameter_value THEN INSERT INTO r(k,v) VALUES ('C4 une seule séance (refus)', 'refus'); END $$;
DO $$ BEGIN
  PERFORM public.set_session_chain((SELECT athlete FROM ids), (SELECT d1 FROM ids), jsonb_build_array(
    jsonb_build_object('kind','workout','sessionId','a'), jsonb_build_object('kind','workout','sessionId','b'),
    jsonb_build_object('kind','workout','sessionId','c'), jsonb_build_object('kind','workout','sessionId','d')));
  INSERT INTO r(k,v) VALUES ('C5 quatre séances (refus)', 'acceptée');
EXCEPTION WHEN invalid_parameter_value THEN INSERT INTO r(k,v) VALUES ('C5 quatre séances (refus)', 'refus'); END $$;
DO $$ BEGIN
  INSERT INTO session_chains(athlete_id, day, items) VALUES ((SELECT athlete FROM ids), (SELECT d1 FROM ids), '[{},{}]');
  INSERT INTO r(k,v) VALUES ('C6 écriture directe (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('C6 écriture directe (refus)', 'refus'); END $$;
-- Une séance déjà liée rejoint un nouvel enchaînement : l'ancien (réduit à 1) disparaît.
SELECT public.set_session_chain(athlete, d1, jsonb_build_array(
  jsonb_build_object('kind','energy','assignmentId',e1), jsonb_build_object('kind','energy','assignmentId',e2),
  jsonb_build_object('kind','workout','sessionId','gainage'))) FROM ids;
INSERT INTO r(k,v) SELECT 'C7 ancien enchaînement libéré (0 / 1 / 3)',
  concat_ws(' / ', (SELECT count(*) FROM session_chains WHERE id = (SELECT id FROM c)),
    count(*), max(jsonb_array_length(items))) FROM session_chains WHERE athlete_id = (SELECT athlete FROM ids);
UPDATE c SET id = (SELECT s.id FROM session_chains s WHERE s.athlete_id = (SELECT athlete FROM ids));

-- ===== Coach tiers et autre athlète : ni lecture ni écriture =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'D1 coach tiers lit (0)', count(*)::text FROM session_chains WHERE athlete_id = (SELECT athlete FROM ids);
DO $$ BEGIN
  PERFORM public.delete_session_chain((SELECT id FROM c));
  INSERT INTO r(k,v) VALUES ('D2 coach tiers supprime (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('D2 coach tiers supprime (refus)', 'refus'); END $$;
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'D3 autre athlète lit (0)', count(*)::text FROM session_chains WHERE athlete_id = (SELECT athlete FROM ids);
DO $$ BEGIN
  PERFORM public.move_session_chain((SELECT id FROM c), (SELECT d2 FROM ids));
  INSERT INTO r(k,v) VALUES ('D4 autre athlète déplace (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('D4 autre athlète déplace (refus)', 'refus'); END $$;

-- ===== Athlète : lit, ne crée pas, détache, déplace =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'E1 athlète lit (1)', count(*)::text FROM session_chains WHERE athlete_id = (SELECT athlete FROM ids);
DO $$ BEGIN
  PERFORM public.set_session_chain((SELECT athlete FROM ids), (SELECT d2 FROM ids), jsonb_build_array(
    jsonb_build_object('kind','workout','sessionId','a'), jsonb_build_object('kind','workout','sessionId','b')));
  INSERT INTO r(k,v) VALUES ('E2 athlète crée (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('E2 athlète crée (refus)', 'refus'); END $$;
SELECT public.detach_from_session_chain((SELECT id FROM c), 'workout:gainage');
INSERT INTO r(k,v) SELECT 'E3 détache une séance (2)', jsonb_array_length(items)::text FROM session_chains WHERE id = (SELECT id FROM c);
SELECT public.move_session_chain((SELECT id FROM c), (SELECT d2 FROM ids));
INSERT INTO r(k,v) SELECT 'E4 déplace l''enchaînement (2030-01-08)', day::text FROM session_chains WHERE id = (SELECT id FROM c);
SELECT public.detach_from_session_chain((SELECT id FROM c), 'energy:' || (SELECT e2 FROM ids));
INSERT INTO r(k,v) SELECT 'E5 réduit à 1 séance : supprimé (0)', count(*)::text FROM session_chains WHERE id = (SELECT id FROM c);

-- ===== Coach : supprime =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO c SELECT (public.set_session_chain(athlete, d1, jsonb_build_array(
  jsonb_build_object('kind','workout','sessionId','x'), jsonb_build_object('kind','energy','assignmentId',e1)))).id FROM ids;
SELECT public.delete_session_chain(id) FROM c;
INSERT INTO r(k,v) SELECT 'F1 coach supprime (0)', count(*)::text FROM session_chains WHERE athlete_id = (SELECT athlete FROM ids);

RESET ROLE;
SELECT k, v FROM r ORDER BY n;
ROLLBACK;
