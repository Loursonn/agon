-- Tests des rendez-vous de l'assistant du coach (migration 20261231220000). Toujours annulé.
-- Lancement : supabase db query --linked -f supabase/tests/coach_api_rendez_vous.sql (agon-test).
-- Chaque ligne k → v : la valeur attendue est dans le libellé.

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, service_role; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, service_role;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach,
  (SELECT p.id FROM profiles p WHERE p.role IN ('coach','coach_athlete') AND p.id <> a.coach_id ORDER BY p.created_at LIMIT 1) AS stranger,
  (now() AT TIME ZONE 'Europe/Paris')::date AS d
FROM profiles a WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id ORDER BY a.created_at LIMIT 1;
GRANT SELECT ON ids TO authenticated, service_role;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND stranger IS NOT NULL)::text FROM ids;
DELETE FROM appointments; DELETE FROM appointment_series; DELETE FROM calendar_connections; DELETE FROM calendar_busy;
DELETE FROM athlete_co_coaches WHERE athlete_id = (SELECT athlete FROM ids);

CREATE FUNCTION pg_temp.try(label text, q text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; INSERT INTO r(k,v) VALUES (label, 'ok');
EXCEPTION WHEN OTHERS THEN INSERT INTO r(k,v) VALUES (label, SQLSTATE); END $$;
CREATE FUNCTION pg_temp.propose(who text, n int, t time) RETURNS uuid LANGUAGE sql AS $$
  SELECT (public.coach_api_appointment_propose(CASE WHEN who = 'coach' THEN i.coach ELSE i.stranger END, i.athlete, i.d + n, t,
    'Europe/Paris', 45, 'Point hebdo', 'lien', 'https://example.com/a')).id FROM ids i $$;

-- ===== Fermé aux comptes connectés =====
SET LOCAL ROLE authenticated;
SELECT pg_temp.try('A1 un compte connecté ne propose pas au nom d''un coach (42501)', $q$SELECT pg_temp.propose('coach', 3, '10:00')$q$);
SELECT pg_temp.try('A2 ni n''annule (42501)', $q$SELECT public.coach_api_appointment_cancel((SELECT coach FROM ids), gen_random_uuid())$q$);

-- ===== Proposer =====
SET LOCAL ROLE service_role;
SELECT pg_temp.try('B1 le coach de la clé propose (ok)', $q$SELECT pg_temp.propose('coach', 3, '10:00')$q$);
SELECT pg_temp.try('B2 pas pour l''athlète d''un autre (42501)', $q$SELECT pg_temp.propose('stranger', 3, '12:00')$q$);
SELECT pg_temp.try('B3 pas dans le passé (RDV04)', $q$SELECT pg_temp.propose('coach', -1, '10:00')$q$);
RESET ROLE;
INSERT INTO r(k,v) SELECT 'B4 heure du coach, en attente (3 10:00 propose)', concat_ws(' ', (starts_at AT TIME ZONE 'Europe/Paris')::date - (SELECT d FROM ids), to_char(starts_at AT TIME ZONE 'Europe/Paris', 'HH24:MI'), status) FROM appointments;
INSERT INTO r(k,v) SELECT 'B5 historique au nom du coach (propose true)', action || ' ' || (actor_id = (SELECT coach FROM ids)) FROM appointment_history;
INSERT INTO r(k,v) SELECT 'B6 l''appelant est rendu (true)', (auth.uid() IS NULL)::text;

-- ===== Heure prise =====
UPDATE appointments SET status = 'confirme';
SET LOCAL ROLE service_role;
SELECT pg_temp.try('C1 un rendez-vous confirmé bloque (RDV01)', $q$SELECT pg_temp.propose('coach', 3, '10:30')$q$);
SELECT pg_temp.try('C2 juste après, libre (ok)', $q$SELECT pg_temp.propose('coach', 3, '10:45')$q$);
RESET ROLE;
INSERT INTO calendar_connections (coach_id, provider, status) SELECT coach, 'google', 'active' FROM ids;
INSERT INTO calendar_busy (coach_id, event_id, starts_at, ends_at) SELECT coach, 'e1', (d + 4 + time '10:00') AT TIME ZONE 'Europe/Paris', (d + 4 + time '11:00') AT TIME ZONE 'Europe/Paris' FROM ids;
SET LOCAL ROLE service_role;
SELECT pg_temp.try('C3 l''agenda n''est jamais révélé (ok)', $q$SELECT pg_temp.propose('coach', 4, '10:00')$q$);

-- ===== Annuler =====
SELECT pg_temp.try('D1 pas le rendez-vous d''un autre coach (42501)', $q$SELECT public.coach_api_appointment_cancel((SELECT stranger FROM ids), (SELECT id FROM appointments ORDER BY starts_at LIMIT 1))$q$);
SELECT pg_temp.try('D2 le coach annule (ok)', $q$SELECT public.coach_api_appointment_cancel((SELECT coach FROM ids), (SELECT id FROM appointments ORDER BY starts_at LIMIT 1))$q$);
SELECT pg_temp.try('D3 deux fois, sans erreur (ok)', $q$SELECT public.coach_api_appointment_cancel((SELECT coach FROM ids), (SELECT id FROM appointments ORDER BY starts_at LIMIT 1))$q$);
RESET ROLE;
INSERT INTO r(k,v) SELECT 'D4 annulé, l''athlète prévenu (annule true)', a.status || ' ' || EXISTS (
  SELECT 1 FROM appointment_history h WHERE h.appointment_id = a.id AND h.action = 'annule' AND h.notify_id = a.athlete_id) FROM appointments a ORDER BY starts_at LIMIT 1;
UPDATE appointments SET status = 'passe' WHERE status = 'propose';
SELECT pg_temp.try('D5 un rendez-vous passé reste (RDV02)', $q$SELECT public.coach_api_appointment_cancel((SELECT coach FROM ids), (SELECT id FROM appointments WHERE status = 'passe' LIMIT 1))$q$);

SELECT k, v FROM r ORDER BY n;
ROLLBACK;
