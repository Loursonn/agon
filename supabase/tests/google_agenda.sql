-- Tests de l'agenda extérieur (migration 20261231180000) : droits, jetons, heures
-- prises, écriture en attente, déplacé ou supprimé dans l'agenda, reprise de
-- l'existant. Toujours annulé (ROLLBACK final).
--
-- Avant application (sur agon-test) :
--   (echo 'BEGIN;'; cat supabase/migrations/20261231180000_google_agenda.sql; \
--    sed '/^BEGIN;$/d' supabase/tests/google_agenda.sql) > /tmp/agenda.sql
--   supabase db query --linked -f /tmp/agenda.sql
-- Chaque ligne k → v : la valeur attendue est dans le libellé.

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, anon; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, anon;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach,
  (SELECT p.id FROM profiles p WHERE p.role = 'athlete' AND p.id <> a.id ORDER BY p.created_at LIMIT 1) AS other,
  public._paris_today() AS d
FROM profiles a WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id
ORDER BY a.created_at LIMIT 1;
GRANT SELECT ON ids TO authenticated, anon;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND other IS NOT NULL)::text FROM ids;

DELETE FROM appointments; DELETE FROM appointment_series; DELETE FROM coach_booking_settings; DELETE FROM calendar_connections; DELETE FROM appointment_calendar;
DELETE FROM athlete_co_coaches WHERE athlete_id IN (SELECT athlete FROM ids UNION SELECT other FROM ids);
UPDATE profiles SET coach_id = NULL WHERE id = (SELECT other FROM ids);
UPDATE profiles SET first_name = 'Léa' WHERE id = (SELECT athlete FROM ids);

CREATE FUNCTION pg_temp.me(p uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true) $$;
CREATE FUNCTION pg_temp.try(label text, q text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; INSERT INTO r(k,v) VALUES (label, 'ok');
EXCEPTION WHEN OTHERS THEN INSERT INTO r(k,v) VALUES (label, SQLSTATE); END $$;
CREATE FUNCTION pg_temp.at(n int, t time) RETURNS timestamptz LANGUAGE sql AS $$
  SELECT ((SELECT d FROM ids) + n + t) AT TIME ZONE 'Europe/Paris' $$;
CREATE FUNCTION pg_temp.hm(t timestamptz) RETURNS text LANGUAGE sql AS $$ SELECT to_char(t AT TIME ZONE 'Europe/Paris', 'HH24:MI') $$;
-- Tout ce qui attend est écrit : comme après un passage réussi.
CREATE FUNCTION pg_temp.push() RETURNS void LANGUAGE sql AS $$
  SELECT public.calendar_pushed(l.id, l.rev, NULL, a.starts_at, a.ends_at) FROM appointment_calendar l JOIN appointments a ON a.id = l.appointment_id WHERE l.rev > l.done_rev $$;
CREATE FUNCTION pg_temp.slots() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(pg_temp.hm(starts_at), ' ' ORDER BY starts_at), '-') FROM public._free_slots((SELECT coach FROM ids), NULL, NULL, now()) $$;

INSERT INTO coach_booking_settings(coach_id, open, hours, horizon_days, min_notice_min)
SELECT coach, true, jsonb_build_array(jsonb_build_object('dow', extract(isodow FROM d + 3)::int - 1, 'start', '09:00', 'end', '12:00')), 6, 0 FROM ids;

-- ===== Droits =====
SET LOCAL ROLE authenticated;
SELECT pg_temp.me(coach) FROM ids;
SELECT pg_temp.try('A1 verrou de synchro illisible (42501)', 'SELECT lock_token FROM calendar_connections');
SELECT pg_temp.try('A2 jetons illisibles (42501)', 'SELECT * FROM calendar_tokens');
SELECT pg_temp.try('A3 lecture d''un jeton par RPC (42501)', format('SELECT * FROM calendar_token_read(%L)', (SELECT coach FROM ids)));
SELECT pg_temp.try('A4 heures prises non modifiables (42501)', 'DELETE FROM calendar_busy');
SELECT pg_temp.try('A5 reprise réservée au serveur (42501)', format('SELECT calendar_adopt(%L,%L,''e'',now(),now(),false)', (SELECT coach FROM ids), (SELECT athlete FROM ids)));
INSERT INTO r(k,v) SELECT 'A6 pas d''agenda : aucun état (0)', count(*)::text FROM public.calendar_status();
RESET ROLE;

-- ===== Connexion et jetons =====
INSERT INTO calendar_oauth_states(state, coach_id, code_verifier, redirect_uri) SELECT 's1', coach, 'v1', 'https://x' FROM ids;
INSERT INTO r(k,v) SELECT 'B1 state d''un autre coach refusé (0)', count(*)::text FROM public.calendar_state_consume('s1', (SELECT athlete FROM ids));
INSERT INTO r(k,v) SELECT 'B2 state bon (v1)', code_verifier FROM public.calendar_state_consume('s1', (SELECT coach FROM ids));
INSERT INTO r(k,v) SELECT 'B3 state à usage unique (0)', count(*)::text FROM public.calendar_state_consume('s1', (SELECT coach FROM ids));
SELECT public.calendar_token_write((SELECT coach FROM ids), 'acces1', 'durable1', now() + interval '1 hour');
SELECT public.calendar_token_write((SELECT coach FROM ids), 'acces2', NULL, now() + interval '1 hour');
INSERT INTO r(k,v) SELECT 'B4 jeton durable gardé (acces2 durable1)', access_token || ' ' || refresh_token FROM public.calendar_token_read((SELECT coach FROM ids));
INSERT INTO r(k,v) SELECT 'B5 agenda pas choisi : créneaux inchangés (09:00 09:45 10:30 11:15)', pg_temp.slots();

-- ===== Agenda choisi =====
INSERT INTO appointments(coach_id, athlete_id, title, starts_at, ends_at, timezone, status, video_mode)
SELECT coach, athlete, 'Point hebdo', pg_temp.at(3, '09:00'), pg_temp.at(3, '09:45'), 'Europe/Paris', 'propose', 'lien' FROM ids;
INSERT INTO r(k,v) SELECT 'C1 pas d''agenda choisi : rien à écrire (0)', count(*)::text FROM appointment_calendar;
SELECT public.calendar_choose((SELECT coach FROM ids), 'cal-a', 'Travail');
INSERT INTO r(k,v) SELECT 'C2 rendez-vous à venir à écrire (1)', count(*)::text FROM public.calendar_links((SELECT coach FROM ids)) WHERE due;
INSERT INTO r(k,v) SELECT 'C3 identifiant valable pour Google (true)', bool_and(event_id ~ '^[a-v0-9]{5,}$')::text FROM appointment_calendar;
INSERT INTO r(k,v) SELECT 'C4 agenda jamais lu : aucun créneau (-)', pg_temp.slots();
CREATE TEMP TABLE c ON COMMIT DROP AS SELECT * FROM public.calendar_claim((SELECT coach FROM ids));
INSERT INTO r(k,v) SELECT 'C5 réservé une fois (1)', count(*)::text FROM c;
INSERT INTO r(k,v) SELECT 'C6 déjà réservé (0)', count(*)::text FROM public.calendar_claim((SELECT coach FROM ids));
SELECT public.calendar_pulled(coach_id, gen_random_uuid(), '[{"id":"z","from":"2030-01-01T10:00:00Z","to":"2030-01-01T11:00:00Z"}]') FROM c;
INSERT INTO r(k,v) SELECT 'C7 mauvais verrou : rien d''écrit (0)', count(*)::text FROM calendar_busy;
SELECT public.calendar_pulled(coach_id, lock_token, jsonb_build_array(
  jsonb_build_object('id', 'dentiste', 'from', pg_temp.at(3, '10:00'), 'to', pg_temp.at(3, '10:30')),
  jsonb_build_object('id', (SELECT event_id FROM appointment_calendar), 'from', pg_temp.at(3, '09:00'), 'to', pg_temp.at(3, '09:45')))) FROM c;
INSERT INTO r(k,v) SELECT 'C8 dentiste évité, rendez-vous compté une fois (10:30 11:15)', pg_temp.slots();
SELECT public.calendar_release(coach_id, lock_token) FROM c;
UPDATE calendar_connections SET last_pull_at = now() - interval '13 hours';
INSERT INTO r(k,v) SELECT 'C9 agenda pas relu depuis 13 h : aucun créneau (-)', pg_temp.slots();
UPDATE calendar_connections SET last_pull_at = now();
SELECT pg_temp.push();
INSERT INTO r(k,v) SELECT 'C10 écrit : plus rien en attente (0)', count(*)::text FROM public.calendar_links((SELECT coach FROM ids)) WHERE due;

-- ===== Agon -> agenda =====
SET LOCAL ROLE authenticated;
SELECT pg_temp.me(athlete) FROM ids;
SELECT public.appointment_accept(id) FROM appointments;
INSERT INTO r(k,v) SELECT 'D0 l''athlète ne lit ni connexion ni heures prises (0 0)', (SELECT count(coach_id) FROM calendar_connections) || ' ' || (SELECT count(*) FROM calendar_busy);
INSERT INTO r(k,v) SELECT 'D1 l''athlète ne voit pas l''état de l''agenda (0)', count(*)::text FROM public.calendar_status();
INSERT INTO r(k,v) SELECT 'D2 sa réponse déclenche une synchro (true)', (public.calendar_sync_target(NULL, (SELECT id FROM appointments)) = (SELECT coach FROM ids))::text;
SELECT pg_temp.me(other) FROM ids;
INSERT INTO r(k,v) SELECT 'D3 pas celle d''un inconnu (true)', (public.calendar_sync_target((SELECT coach FROM ids)) IS NULL)::text;
RESET ROLE;
INSERT INTO r(k,v) SELECT 'D4 confirmation à écrire (1)', count(*)::text FROM public.calendar_links((SELECT coach FROM ids)) WHERE due AND status = 'confirme';
UPDATE calendar_connections SET last_error = 'injoignable';
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
INSERT INTO r(k,v) SELECT 'D4b agenda injoignable avec une réponse à écrire (true)', late::text FROM public.calendar_status();
RESET ROLE;
UPDATE calendar_connections SET last_error = NULL;
SELECT public.calendar_push_failed(id, 'panne') FROM appointment_calendar;
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
INSERT INTO r(k,v) SELECT 'D5 panne : agenda pas à jour (true 1)', late::text || ' ' || pending FROM public.calendar_status();
RESET ROLE;
SELECT pg_temp.push();
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
INSERT INTO r(k,v) SELECT 'D6 repris : à jour (false 0)', late::text || ' ' || pending FROM public.calendar_status();
RESET ROLE;

-- ===== Agenda -> Agon =====
UPDATE appointment_history SET notified_at = now();
INSERT INTO r(k,v) SELECT 'E1 déplacé dans l''agenda (true)', public.calendar_event_moved(id, pg_temp.at(3, '11:00'), pg_temp.at(3, '11:45'))::text FROM appointment_calendar;
INSERT INTO r(k,v) SELECT 'E2 de nouveau en attente (propose 11:00)', status || ' ' || pg_temp.hm(starts_at) FROM appointments;
INSERT INTO r(k,v) SELECT 'E3 athlète à prévenir (1)', count(*)::text FROM appointment_history WHERE action = 'deplace' AND notify_id = (SELECT athlete FROM ids) AND notified_at IS NULL;
INSERT INTO r(k,v) SELECT 'E4 rejoué : rien (false)', public.calendar_event_moved(id, pg_temp.at(3, '11:00'), pg_temp.at(3, '11:45'))::text FROM appointment_calendar;
SELECT pg_temp.push();
UPDATE appointments SET starts_at = pg_temp.at(3, '10:00'), ends_at = pg_temp.at(3, '10:45');
INSERT INTO r(k,v) SELECT 'E5 bougé des deux côtés : Agon gagne (false)', public.calendar_event_moved(id, pg_temp.at(4, '08:00'), pg_temp.at(4, '08:45'))::text FROM appointment_calendar;
SELECT pg_temp.push();
UPDATE appointments SET status = 'confirme'; SELECT pg_temp.push();
SELECT public.calendar_event_moved(id, pg_temp.at(3, '10:00'), pg_temp.at(3, '11:00')) FROM appointment_calendar;
INSERT INTO r(k,v) SELECT 'E6 durée seule : reste confirmé (confirme 11:00)', status || ' ' || pg_temp.hm(ends_at) FROM appointments;
UPDATE appointment_history SET notified_at = now();
SELECT public.calendar_event_deleted(id) FROM appointment_calendar;
INSERT INTO r(k,v) SELECT 'E7 supprimé dans l''agenda (annule 0)', a.status || ' ' || (SELECT count(*) FROM public.calendar_links((SELECT coach FROM ids)) WHERE due) FROM appointments a;
INSERT INTO r(k,v) SELECT 'E8 athlète prévenu (1)', count(*)::text FROM appointment_history WHERE action = 'annule' AND notify_id = (SELECT athlete FROM ids) AND notified_at IS NULL;

-- ===== Reprise de l'existant =====
DELETE FROM appointments; DELETE FROM appointment_calendar;
SELECT pg_temp.try('F1 pas son athlète (42501)', format('SELECT calendar_adopt(%L,%L,''ev0'',%L,%L,false)', (SELECT coach FROM ids), (SELECT other FROM ids), pg_temp.at(2, '09:00'), pg_temp.at(2, '09:45')));
SELECT public.calendar_adopt((SELECT coach FROM ids), (SELECT athlete FROM ids), 'ev1', pg_temp.at(2, '09:00'), pg_temp.at(2, '09:45'), false);
INSERT INTO r(k,v) SELECT 'F2 événement isolé repris (propose ev1 true)', a.status || ' ' || l.event_id || ' ' || l.adopted FROM appointments a JOIN appointment_calendar l ON l.appointment_id = a.id;
SELECT pg_temp.try('F3 déjà relié (RDV05)', format('SELECT calendar_adopt(%L,%L,''ev1'',%L,%L,false)', (SELECT coach FROM ids), (SELECT athlete FROM ids), pg_temp.at(2, '09:00'), pg_temp.at(2, '09:45')));
SELECT public.calendar_adopt((SELECT coach FROM ids), (SELECT athlete FROM ids), 'ev2', pg_temp.at(6, '09:00'), pg_temp.at(6, '09:45'), false, NULL, 'serie1', 1);
INSERT INTO r(k,v) SELECT 'F4 série : une seule date proposée, sans événement créé (1 true)', count(*) || ' ' || bool_and(l.event_id IS NULL AND l.adopted) FROM appointments a JOIN appointment_calendar l ON l.appointment_id = a.id WHERE a.series_id IS NOT NULL;
SELECT public.calendar_choose((SELECT coach FROM ids), 'cal-a', 'Travail');
INSERT INTO r(k,v) SELECT 'F5 même agenda rechoisi : série toujours reliée (1)', count(*)::text FROM appointment_series WHERE calendar_event_id = 'serie1';
SELECT public.appointments_tick(pg_temp.at(7, '08:00'));
INSERT INTO r(k,v) SELECT 'F6 semaine suivante proposée dans la même série (2)', count(*)::text FROM appointments WHERE series_id IS NOT NULL;
UPDATE appointments SET status = 'refuse' WHERE series_day = (SELECT d + 6 FROM ids);
INSERT INTO r(k,v) SELECT 'F7 répondre à une semaine ne touche pas l''autre (propose)', status FROM appointments WHERE series_day = (SELECT d + 13 FROM ids);
-- Répétition déjà posée dans Agon ET dans l'agenda.
DELETE FROM appointments; DELETE FROM appointment_series; DELETE FROM appointment_calendar;
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_propose((SELECT athlete FROM ids), pg_temp.at(5, '18:00'), 45, 'Point hebdo', 'Europe/Paris', 'lien', NULL, NULL, true);
RESET ROLE;
SELECT pg_temp.push();
SELECT public.calendar_adopt((SELECT coach FROM ids), (SELECT athlete FROM ids), 'ev3', pg_temp.at(5, '18:00'), pg_temp.at(5, '18:45'), false, NULL, 'serie2', 1);
INSERT INTO r(k,v) SELECT 'F8 pas de doublon : une série, un rendez-vous (1 1)', (SELECT count(*) FROM appointment_series) || ' ' || (SELECT count(*) FROM appointments);
INSERT INTO r(k,v) SELECT 'F9 l''événement d''Agon à effacer (1)', count(*)::text FROM appointment_calendar WHERE appointment_id IS NULL AND NOT adopted AND rev > done_rev AND event_id ~ '^agon[0-9a-f]{32}$';
INSERT INTO r(k,v) SELECT 'F10 le rendez-vous attend l''événement de la série (1)', count(*)::text FROM appointment_calendar WHERE appointment_id IS NOT NULL AND adopted AND event_id IS NULL;

-- ===== Fin =====
CREATE TEMP TABLE sec ON COMMIT DROP AS SELECT access_secret_id a, refresh_secret_id b FROM calendar_tokens;
DELETE FROM appointments;
INSERT INTO r(k,v) SELECT 'G1 rendez-vous effacé (compte supprimé) : liens gardés pour nettoyer (true)', (count(*) > 0 AND bool_and(appointment_id IS NULL))::text FROM appointment_calendar;
UPDATE coach_booking_settings SET video_mode = 'meet';
SELECT public.calendar_disconnect((SELECT coach FROM ids));
INSERT INTO r(k,v) SELECT 'G2 déconnecté : jetons effacés du Vault (0)', count(*)::text FROM vault.secrets WHERE id IN (SELECT a FROM sec UNION SELECT b FROM sec);
INSERT INTO r(k,v) SELECT 'G3 plus rien de l''agenda (0 0 lien)', (SELECT count(*) FROM calendar_busy) || ' ' || (SELECT count(*) FROM appointment_calendar) || ' ' || (SELECT video_mode FROM coach_booking_settings);
INSERT INTO r(k,v) SELECT 'G4 créneaux de nouveau libres (09:00 09:45 10:30 11:15)', pg_temp.slots();

SELECT k, v FROM r ORDER BY n;
ROLLBACK;
