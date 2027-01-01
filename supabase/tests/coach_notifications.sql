-- Tests des notifications coach (migration 20261224160000) : activation,
-- blessure, mot sur une séance, weekly review, séances d'hier, droits.
-- Toujours annulé (ROLLBACK final).
--
-- Avant application (sur agon-test) :
--   (echo 'BEGIN;'; cat supabase/migrations/20261224160000_coach_notifications.sql; \
--    sed '/^BEGIN;$/d' supabase/tests/coach_notifications.sql) > /tmp/notifs-coach.sql
--   supabase db query --linked -f /tmp/notifs-coach.sql
-- Chaque ligne k → v : la valeur attendue est dans le libellé.

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, anon; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, anon;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach,
  (SELECT p.id FROM profiles p WHERE p.role IN ('coach','coach_athlete') AND p.id <> a.coach_id AND NOT p.is_admin
     ORDER BY p.created_at LIMIT 1) AS co_coach,
  public._paris_today() AS d,
  gen_random_uuid() AS w_done, gen_random_uuid() AS w_quiet, gen_random_uuid() AS w_miss, gen_random_uuid() AS injury
FROM profiles a
WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id
ORDER BY a.created_at LIMIT 1;
GRANT SELECT ON ids TO authenticated, anon;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND co_coach IS NOT NULL)::text FROM ids;

-- État connu : un seul coach, un co-coach, aucun envoi, aucune séance hier.
DELETE FROM push_subscriptions; DELETE FROM notification_settings;
DELETE FROM notification_log;   DELETE FROM notification_events;
DELETE FROM athlete_co_coaches WHERE athlete_id = (SELECT athlete FROM ids);
INSERT INTO athlete_co_coaches(athlete_id, co_coach_id, added_by_role) SELECT athlete, co_coach, 'coach' FROM ids;
UPDATE profiles SET first_name = 'Léa', coach_hidden = false WHERE id = (SELECT athlete FROM ids);
DELETE FROM workout_logs WHERE scheduled_date = (SELECT d - 1 FROM ids);
DELETE FROM energy_session_assignments WHERE scheduled_date = (SELECT d - 1 FROM ids);
DELETE FROM athlete_life_events WHERE athlete_id = (SELECT athlete FROM ids);

-- ===== Activation : l'annonce attend que le coach ait un appareil =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
SET LOCAL ROLE authenticated;
SELECT public.register_push_subscription('https://push.example.invalid/a1', 'k', 'a', 'ios');
SELECT public.register_push_subscription('https://push.example.invalid/a1', 'k', 'a', 'ios');
SELECT public.register_push_subscription('https://push.example.invalid/a2', 'k', 'a', 'desktop');
DO $$ BEGIN
  PERFORM public.notification_claim_due_team(now());
  INSERT INTO r(k,v) VALUES ('A0 calcul des envois par un athlète (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('A0 calcul des envois par un athlète (refus)', 'refus'); END $$;
DO $$ BEGIN
  PERFORM public._notify_coaches((SELECT athlete FROM ids), 'athlete_alert', 'x');
  INSERT INTO r(k,v) VALUES ('A00 fabriquer une annonce (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('A00 fabriquer une annonce (refus)', 'refus'); END $$;
RESET ROLE;
INSERT INTO r(k,v) SELECT 'A1 une annonce par coach, une seule fois (2)', count(*)::text FROM notification_events WHERE kind = 'athlete_activated';
CREATE TEMP TABLE due ON COMMIT DROP AS
SELECT 'x'::text AS at, * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '12:00') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'A2 coach sans appareil : rien ne part (0)', count(*)::text FROM due;

SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
SELECT public.register_push_subscription('https://push.example.invalid/c1', 'k', 'a', 'desktop');
INSERT INTO due SELECT 'actif', * FROM public.notification_claim_due_team(((SELECT d + 5 FROM ids) + time '12:00') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'A3 le coach active 5 jours après : il l''apprend (athlete_activated/Léa)',
  string_agg((parts->'items'->0->>'kind') || '/' || (parts->'items'->0->>'name'), ',') FROM due WHERE at = 'actif' AND user_id = (SELECT coach FROM ids);
INSERT INTO r(k,v) SELECT 'A4 journal sans prénom ({"count": 1})', parts::text FROM notification_log WHERE kind = 'team';
DELETE FROM notification_log; DELETE FROM due;

-- ===== Mot sur une séance, weekly review : une fois par heure =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO workout_logs(id, athlete_id, coach_id, session_id, session_name, scheduled_date, status)
SELECT w_done, athlete, coach, 't1', 'Force', d, 'planned' FROM ids UNION ALL
SELECT w_quiet, athlete, coach, 't2', 'Force 2', d, 'planned' FROM ids;
UPDATE workout_logs SET athlete_modifications = '{"sessionComment":"en cours"}' WHERE id = (SELECT w_done FROM ids);
INSERT INTO r(k,v) SELECT 'B1 séance pas terminée (0)', count(*)::text FROM notification_events WHERE kind = 'athlete_comment';
UPDATE workout_logs SET status = 'completed', rpe_score = 7 WHERE id = (SELECT w_done FROM ids);
UPDATE workout_logs SET athlete_modifications = '{"sessionComment":"fini, dur"}' WHERE id = (SELECT w_done FROM ids);
UPDATE workout_logs SET status = 'completed', athlete_modifications = '{"sessionComment":"  ","exerciceComments":{"a":""}}' WHERE id = (SELECT w_quiet FROM ids);
INSERT INTO r(k,v) SELECT 'B2 un mot, une annonce ; mot vide, rien (1)', count(*)::text FROM notification_events WHERE kind = 'athlete_comment';
INSERT INTO due SELECT 'mot', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '12:00') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'B3 envoyé (athlete_comment)', parts->'items'->0->>'kind' FROM due WHERE at = 'mot';
INSERT INTO r(k,v) SELECT 'B3b cible : la séance et son jour (true)',
  (parts->'items'->0->'target' = jsonb_build_object('type', 'workout', 'id', (SELECT w_done FROM ids), 'day', (SELECT d FROM ids)))::text FROM due WHERE at = 'mot';
INSERT INTO weekly_reviews(athlete_id, week_start, status) SELECT athlete, DATE '2099-01-05', 'draft' FROM ids;
INSERT INTO r(k,v) SELECT 'B4 brouillon de review (0)', count(*)::text FROM notification_events WHERE kind = 'athlete_review';
UPDATE weekly_reviews SET status = 'submitted', submitted_at = now(), light = 'green' WHERE athlete_id = (SELECT athlete FROM ids) AND week_start = DATE '2099-01-05';
INSERT INTO due SELECT 'review30', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '12:30') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'B5 review 30 min après : attend (0)', count(*)::text FROM due WHERE at = 'review30';

-- ===== Blessure : au passage suivant, avec ce qui attendait =====
INSERT INTO medical_entries(id, athlete_id, title, status, created_by) SELECT injury, athlete, 'Test', 'en_cours', athlete FROM ids;
INSERT INTO injury_followups(entry_id, athlete_id, day, pain_level) SELECT injury, athlete, d, 5 FROM ids;
INSERT INTO r(k,v) SELECT 'C1 blessure + suivi du jour : une annonce (1)', count(*)::text FROM notification_events WHERE kind = 'athlete_alert';
INSERT INTO due SELECT 'nuit', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '21:30') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'C2 21 h 30 : silence (0)', count(*)::text FROM due WHERE at = 'nuit';
INSERT INTO due SELECT 'alerte', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '12:45') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'C3 12 h 45 : alerte et review ensemble (athlete_alert,athlete_review)',
  (SELECT string_agg(i->>'kind', ',' ORDER BY i->>'kind') FROM jsonb_array_elements(parts->'items') i) FROM due WHERE at = 'alerte';
INSERT INTO r(k,v) SELECT 'C3b cibles : la blessure, la semaine de la review (injury,review:2099-01-05)',
  (SELECT string_agg((i->'target'->>'type') || coalesce(':' || (i->'target'->>'day'), ''), ',' ORDER BY i->>'kind') FROM jsonb_array_elements(parts->'items') i) FROM due WHERE at = 'alerte';
INSERT INTO r(k,v) SELECT 'C3c référence inconnue ou élément supprimé : pas de cible (0)',
  count(t)::text FROM (SELECT public._notification_target(x) AS t FROM unnest(ARRAY['x', 'alert:pas-un-uuid:2026-01-01', 'workout:' || gen_random_uuid(), 'autre:' || gen_random_uuid()]) x) q;
INSERT INTO due SELECT 'encore', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '14:00') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'C4 plus rien ensuite (0)', count(*)::text FROM due WHERE at = 'encore';

-- Le coach écrit lui-même la blessure : pas d'annonce.
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
DELETE FROM notification_events WHERE kind = 'athlete_alert';
INSERT INTO medical_entries(athlete_id, title, status, created_by) SELECT athlete, 'Test 2', 'en_cours', coach FROM ids;
INSERT INTO r(k,v) SELECT 'C5 blessure saisie par le coach (0)', count(*)::text FROM notification_events WHERE kind = 'athlete_alert';

-- Type coupé dans les réglages.
INSERT INTO notification_settings(user_id, athlete_alert) SELECT coach, false FROM ids;
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO injury_followups(entry_id, athlete_id, day, pain_level) SELECT injury, athlete, d + 1, 5 FROM ids;
INSERT INTO due SELECT 'coupe', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '15:00') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'C6 alerte coupée (0)', count(*)::text FROM due WHERE at = 'coupe';

-- ===== 8 h : séances d'hier sans réponse =====
INSERT INTO workout_logs(id, athlete_id, coach_id, session_id, session_name, scheduled_date, status)
SELECT w_miss, athlete, coach, 't3', 'Force', d - 1, 'planned' FROM ids;
INSERT INTO due SELECT 'h0745', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '07:45') AT TIME ZONE 'Europe/Paris');
INSERT INTO due SELECT 'h0800', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '08:00') AT TIME ZONE 'Europe/Paris');
INSERT INTO due SELECT 'h0815', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '08:15') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'D1 un seul message, à 8 h (h0800:team_morning)', string_agg(at || ':' || kind, ',') FROM due WHERE at LIKE 'h08%' OR at LIKE 'h07%';
INSERT INTO r(k,v) SELECT 'D2 Léa citée (Léa)', parts->'items'->0->>'name' FROM due WHERE at = 'h0800';
INSERT INTO r(k,v) SELECT 'D2b cible : la journée d''hier (true)', ((parts->'items'->0->'target'->>'day')::date = (SELECT d - 1 FROM ids))::text FROM due WHERE at = 'h0800';
DELETE FROM notification_log WHERE kind = 'team_morning';
UPDATE workout_logs SET status = 'completed' WHERE id = (SELECT w_miss FROM ids);
INSERT INTO due SELECT 'fait', * FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '08:30') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'D3 séance validée entre-temps (0)', count(*)::text FROM due WHERE at = 'fait';

-- Les messages « coach » ne mangent pas les 3 par jour de l'athlète, et
-- notification_claim_due laisse les annonces du coach en attente.
DELETE FROM notification_events; DELETE FROM notification_settings;
INSERT INTO notification_events(user_id, kind, ref, about, created_at) SELECT coach, 'athlete_activated', 'x', athlete, now() - interval '9 days' FROM ids;
SELECT count(*) FROM public.notification_claim_due(((SELECT d FROM ids) + time '12:00') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'E1 annonce du coach intacte (1)', count(*)::text FROM notification_events WHERE sent_at IS NULL;
UPDATE profiles SET coach_id = NULL WHERE id = (SELECT athlete FROM ids);
SELECT count(*) FROM public.notification_claim_due_team(((SELECT d FROM ids) + time '16:00') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'E2 coach qui ne suit plus : fermée sans envoi (0)', count(*)::text FROM notification_events WHERE sent_at IS NULL;

SELECT k, v FROM r ORDER BY n;
ROLLBACK;
