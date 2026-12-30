-- Tests des notifications athlète (migration 20261221100000) : abonnement,
-- droits, vue coach, déclencheurs, créneaux, plafond de 3/jour, essai.
-- Toujours annulé (ROLLBACK final).
--
-- Avant application (sur agon-test) :
--   (echo 'BEGIN;'; cat supabase/migrations/20261221100000_athlete_notifications.sql; \
--    sed '/^BEGIN;$/d' supabase/tests/athlete_notifications.sql) > /tmp/notifs.sql
--   supabase db query --linked -f /tmp/notifs.sql
-- Chaque ligne k → v : la valeur attendue est dans le libellé.

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, anon; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, anon;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach,
  (SELECT p.id FROM profiles p WHERE p.role IN ('coach','coach_athlete') AND p.id <> a.coach_id AND NOT p.is_admin
     AND NOT EXISTS (SELECT 1 FROM athlete_co_coaches cc WHERE cc.athlete_id = a.id AND cc.co_coach_id = p.id)
     ORDER BY p.created_at LIMIT 1) AS other_coach,
  (SELECT o.id FROM profiles o WHERE o.role = 'athlete' AND o.id <> a.id ORDER BY o.created_at LIMIT 1) AS other_athlete,
  public._paris_today() AS d
FROM profiles a
WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id
ORDER BY a.created_at LIMIT 1;
GRANT SELECT ON ids TO authenticated, anon;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND other_coach IS NOT NULL AND other_athlete IS NOT NULL)::text FROM ids;

-- Partir d'un état connu pour cet athlète : aucun wellness aujourd'hui, rien d'envoyé.
DELETE FROM wellness_entries WHERE athlete_id = (SELECT athlete FROM ids) AND day = (SELECT d FROM ids);
DELETE FROM push_subscriptions;
DELETE FROM notification_log;
DELETE FROM notification_events;

SET LOCAL ROLE authenticated;

-- ===== Athlète : active les notifications sur son téléphone =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
SELECT public.register_push_subscription('https://push.example.invalid/a1', 'BPk', 'au', 'ios');
SELECT public.register_push_subscription('https://push.example.invalid/a1', 'BPk2', 'au2', 'ios');
INSERT INTO r(k,v) SELECT 'A1 même appareil réenregistré (1)', count(*)::text FROM push_subscriptions;
INSERT INTO r(k,v) SELECT 'A2 clé mise à jour (BPk2)', p256dh FROM push_subscriptions;
DO $$ BEGIN
  INSERT INTO public.push_subscriptions(user_id, endpoint, p256dh, auth) VALUES ((SELECT athlete FROM ids), 'https://x.invalid/z', 'a', 'b');
  INSERT INTO r(k,v) VALUES ('A3 écriture directe (refus)', 'acceptée');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('A3 écriture directe (refus)', 'refus'); END $$;
DO $$ BEGIN
  PERFORM public.register_push_subscription('http://push.example.invalid/a1', 'a', 'b', 'ios');
  INSERT INTO r(k,v) VALUES ('A4 endpoint non https (refus)', 'acceptée');
EXCEPTION WHEN invalid_parameter_value THEN INSERT INTO r(k,v) VALUES ('A4 endpoint non https (refus)', 'refus'); END $$;
INSERT INTO notification_settings(user_id, missed_workout) SELECT athlete, false FROM ids;
INSERT INTO r(k,v) SELECT 'A5 réglage enregistré (false)', missed_workout::text FROM notification_settings;
DO $$ BEGIN
  PERFORM public.notification_claim_due(now());
  INSERT INTO r(k,v) VALUES ('A6 calcul des envois (refus)', 'accepté');
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO r(k,v) VALUES ('A6 calcul des envois (refus)', 'refus'); END $$;

-- ===== Autre athlète : ne voit rien, ne retire rien =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_athlete, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'B1 autre athlète lit les abonnements (0)', count(*)::text FROM push_subscriptions;
INSERT INTO r(k,v) SELECT 'B2 autre athlète lit les réglages (0)', count(*)::text FROM notification_settings;
SELECT public.unregister_push_subscription('https://push.example.invalid/a1');
INSERT INTO r(k,v) SELECT 'B3 statut coach demandé par un athlète (0)', count(*)::text
  FROM public.notification_status_for_athletes(ARRAY[(SELECT athlete FROM ids)]);

-- ===== Coachs : statut =====
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'C1 son coach voit 1 appareil (1)', devices::text
  FROM public.notification_status_for_athletes(ARRAY[(SELECT athlete FROM ids)]);
INSERT INTO r(k,v) SELECT 'C2 son coach ne lit pas les abonnements (0)', count(*)::text FROM push_subscriptions;
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', other_coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO r(k,v) SELECT 'C3 coach tiers (0)', count(*)::text
  FROM public.notification_status_for_athletes(ARRAY[(SELECT athlete FROM ids)]);

RESET ROLE;

-- ===== Déclencheurs =====
-- Le coach laisse un retour → un événement.
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
INSERT INTO weekly_retours(athlete_id, coach_id, week_start, comment)
SELECT athlete, coach, DATE '2099-01-05', 'Bonne semaine' FROM ids;
INSERT INTO r(k,v) SELECT 'D1 retour du coach → événement (1)', count(*)::text FROM notification_events WHERE kind = 'coach_feedback';
-- Le coach réécrit le programme deux fois → un seul événement « programme » ce jour.
INSERT INTO app_data(athlete_id, key, value) SELECT athlete, 'asp:prog', '{"v":1}'::jsonb FROM ids
  ON CONFLICT (athlete_id, key) DO UPDATE SET value = excluded.value;
UPDATE app_data SET value = '{"v":2}'::jsonb WHERE athlete_id = (SELECT athlete FROM ids) AND key = 'asp:prog';
INSERT INTO r(k,v) SELECT 'D2 programme modifié 2 fois → 1 événement (1)', count(*)::text FROM notification_events WHERE kind = 'program';
-- L'athlète écrit lui-même → rien.
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', athlete, 'role','authenticated')::text FROM ids), true);
DELETE FROM notification_events WHERE kind = 'program';
UPDATE app_data SET value = '{"v":3}'::jsonb WHERE athlete_id = (SELECT athlete FROM ids) AND key = 'asp:prog';
INSERT INTO r(k,v) SELECT 'D3 athlète modifie lui-même (0)', count(*)::text FROM notification_events WHERE kind = 'program';
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
UPDATE app_data SET value = '{"v":4}'::jsonb WHERE athlete_id = (SELECT athlete FROM ids) AND key = 'asp:prog';
-- Compétition demain.
INSERT INTO competitions(coach_id, athlete_id, name, date) SELECT coach, athlete, 'Hyrox Test', d + 1 FROM ids;
SELECT set_config('request.jwt.claims', '', true);

-- ===== Créneaux =====
CREATE TEMP TABLE due ON COMMIT DROP AS
SELECT 'h0800'::text AS at, * FROM public.notification_claim_due(((SELECT d FROM ids) + time '08:15') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'E1 8 h 15 : retour coach + matin (coach,morning)', string_agg(kind, ',' ORDER BY kind) FROM due WHERE at = 'h0800' AND user_id = (SELECT athlete FROM ids);
INSERT INTO r(k,v) SELECT 'E1b cible du retour coach (retour:2099-01-05)', (parts->'target'->>'type') || ':' || (parts->'target'->>'day') FROM due WHERE at = 'h0800' AND kind = 'coach';
INSERT INTO r(k,v) SELECT 'E2 matin : wellness manquant (true)', parts->>'wellness' FROM due WHERE at = 'h0800' AND kind = 'morning';
INSERT INTO r(k,v) SELECT 'E3 matin : séances d''hier coupées dans les réglages (0)', jsonb_array_length(parts->'missed')::text FROM due WHERE at = 'h0800' AND kind = 'morning';
INSERT INTO due SELECT 'h0830', * FROM public.notification_claim_due(((SELECT d FROM ids) + time '08:30') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'E4 8 h 30 : rien de nouveau (0)', count(*)::text FROM due WHERE at = 'h0830';
-- Nouveau retour 30 min après le premier : attend l'heure.
SELECT set_config('request.jwt.claims', (SELECT json_build_object('sub', coach, 'role','authenticated')::text FROM ids), true);
UPDATE weekly_retours SET comment = 'Bonne semaine, garde le rythme' WHERE athlete_id = (SELECT athlete FROM ids) AND week_start = DATE '2099-01-05';
SELECT set_config('request.jwt.claims', '', true);
INSERT INTO due SELECT 'h0845', * FROM public.notification_claim_due(((SELECT d FROM ids) + time '08:45') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'E5 2ᵉ retour < 1 h après (0)', count(*)::text FROM due WHERE at = 'h0845';
INSERT INTO due SELECT 'h1105', * FROM public.notification_claim_due(((SELECT d FROM ids) + time '11:05') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'E6 11 h 05 : 2ᵉ retour + 2ᵉ rappel wellness → plafond (coach)', string_agg(kind, ',' ORDER BY kind) FROM due WHERE at = 'h1105';
INSERT INTO r(k,v) SELECT 'E7 envois du jour (3)', count(*)::text FROM notification_log WHERE kind <> 'test';
INSERT INTO due SELECT 'h1905', * FROM public.notification_claim_due(((SELECT d FROM ids) + time '19:05') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'E8 19 h 05 : plafond atteint (0)', count(*)::text FROM due WHERE at = 'h1905';

-- Un envoi qui n'a atteint aucun appareil ne compte pas dans le plafond.
UPDATE notification_log SET delivered = 0 WHERE kind = 'coach';
INSERT INTO due SELECT 'h1910', * FROM public.notification_claim_due(((SELECT d FROM ids) + time '19:10') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'E9 19 h 10 après 2 échecs : soir (evening)', string_agg(kind, ',') FROM due WHERE at = 'h1910';
INSERT INTO r(k,v) SELECT 'E10 soir : programme modifié (true)', parts->>'program' FROM due WHERE at = 'h1910';
INSERT INTO r(k,v) SELECT 'E11 soir : compétition demain (Hyrox Test)', parts->'tomorrow'->0->>'name' FROM due WHERE at = 'h1910';
INSERT INTO due SELECT 'h2130', * FROM public.notification_claim_due(((SELECT d FROM ids) + time '21:30') AT TIME ZONE 'Europe/Paris');
INSERT INTO r(k,v) SELECT 'E12 21 h 30 : silence (0)', count(*)::text FROM due WHERE at = 'h2130';

-- Montre à reconnecter (écrit par une Edge Function : pas d'utilisateur).
-- (statut de départ ≠ active : le déclencheur de consentement ne vérifie que « active »)
DELETE FROM provider_connections WHERE athlete_id = (SELECT athlete FROM ids) AND provider = 'coros';
INSERT INTO provider_connections(athlete_id, provider, status) SELECT athlete, 'coros', 'consent_withdrawn' FROM ids;
UPDATE provider_connections SET status = 'needs_reauth' WHERE athlete_id = (SELECT athlete FROM ids) AND provider = 'coros';
INSERT INTO r(k,v) SELECT 'F1 montre déconnectée → événement (1)', count(*)::text FROM notification_events WHERE kind = 'watch';

-- ===== Essai et compte rendu =====
INSERT INTO r(k,v) SELECT 'G1 1er essai accepté (true)', (public.notification_claim_test((SELECT athlete FROM ids), now()) IS NOT NULL)::text;
INSERT INTO r(k,v) SELECT 'G2 2ᵉ essai dans la minute (true)', (public.notification_claim_test((SELECT athlete FROM ids), now() + interval '10 seconds') IS NULL)::text;
SELECT public.notification_report((SELECT log_id FROM due WHERE at = 'h1910'), 0, '{}', ARRAY['https://push.example.invalid/a1'], '{}');
INSERT INTO r(k,v) SELECT 'G3 abonnement expiré retiré (0)', count(*)::text FROM push_subscriptions;

SELECT k, v FROM r ORDER BY n;
ROLLBACK;
