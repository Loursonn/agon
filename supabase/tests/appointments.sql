-- Tests des rendez-vous coach / athlète (migration 20261231120000) : droits,
-- créneaux, double réservation, réponses, séries et changement d'heure, notifications.
-- Toujours annulé (ROLLBACK final).
--
-- Avant application (sur agon-test) :
--   (echo 'BEGIN;'; cat supabase/migrations/20261231120000_appointments.sql; \
--    sed '/^BEGIN;$/d' supabase/tests/appointments.sql) > /tmp/rdv.sql
--   supabase db query --linked -f /tmp/rdv.sql
-- Chaque ligne k → v : la valeur attendue est dans le libellé.

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, anon; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, anon;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach,
  (SELECT p.id FROM profiles p WHERE p.role = 'athlete' AND p.id <> a.id ORDER BY p.created_at LIMIT 1) AS other,
  (SELECT p.id FROM profiles p WHERE p.role IN ('coach','coach_athlete') AND p.id <> a.coach_id AND NOT p.is_admin
     ORDER BY p.created_at LIMIT 1) AS co_coach,
  public._paris_today() AS d
FROM profiles a WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id
ORDER BY a.created_at LIMIT 1;
GRANT SELECT ON ids TO authenticated, anon;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND other IS NOT NULL AND co_coach IS NOT NULL)::text FROM ids;

DELETE FROM appointments; DELETE FROM appointment_series; DELETE FROM coach_booking_settings;
DELETE FROM push_subscriptions; DELETE FROM notification_settings;
DELETE FROM athlete_co_coaches WHERE athlete_id IN (SELECT athlete FROM ids UNION SELECT other FROM ids);
UPDATE profiles SET coach_id = (SELECT coach FROM ids) WHERE id = (SELECT other FROM ids);
UPDATE profiles SET first_name = 'Léa' WHERE id = (SELECT athlete FROM ids);
UPDATE profiles SET first_name = 'Coach' WHERE id = (SELECT coach FROM ids);

CREATE FUNCTION pg_temp.me(p uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true) $$;
-- Exécute, note « ok » ou le SQLSTATE.
CREATE FUNCTION pg_temp.try(label text, q text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; INSERT INTO r(k,v) VALUES (label, 'ok');
EXCEPTION WHEN OTHERS THEN INSERT INTO r(k,v) VALUES (label, SQLSTATE); END $$;
-- Heure de Paris, dans n jours.
CREATE FUNCTION pg_temp.at(n int, t time) RETURNS timestamptz LANGUAGE sql AS $$
  SELECT ((SELECT d FROM ids) + n + t) AT TIME ZONE 'Europe/Paris' $$;
CREATE FUNCTION pg_temp.hm(t timestamptz) RETURNS text LANGUAGE sql AS $$ SELECT to_char(t AT TIME ZONE 'Europe/Paris', 'HH24:MI') $$;

-- ===== Disponibilités =====
SET LOCAL ROLE authenticated;
SELECT pg_temp.me(coach) FROM ids;
INSERT INTO coach_booking_settings(coach_id, open, hours, horizon_days, min_notice_min)
SELECT coach, false, jsonb_build_array(
  jsonb_build_object('dow', extract(isodow FROM d + 3)::int - 1, 'start', '09:00', 'end', '12:00')), 6, 0 FROM ids;
SELECT pg_temp.try('A1 plage à l''envers (23514)', $q$UPDATE coach_booking_settings SET hours = '[{"dow":1,"start":"12:00","end":"09:00"}]'$q$);
SELECT pg_temp.try('A2 lien visio sans https (23514)', $q$UPDATE coach_booking_settings SET video_url = 'javascript:alert(1)'$q$);
SELECT pg_temp.me(athlete) FROM ids;
INSERT INTO r(k,v) SELECT 'A3 réglages invisibles pour l''athlète (0)', count(*)::text FROM coach_booking_settings;
INSERT INTO r(k,v) SELECT 'A4 créneaux fermés : ouvert ? (false)', public.appointment_booking_open((SELECT coach FROM ids))::text;
INSERT INTO r(k,v) SELECT 'A5 créneaux fermés : aucun (0)', count(*)::text FROM public.appointment_slots((SELECT coach FROM ids));
SELECT pg_temp.try('A6 un athlète ne se crée pas de disponibilités (42501)', format('INSERT INTO coach_booking_settings(coach_id) VALUES (%L)', (SELECT athlete FROM ids)));
SELECT pg_temp.me(coach) FROM ids;
UPDATE coach_booking_settings SET open = true;
SELECT pg_temp.me(athlete) FROM ids;
INSERT INTO r(k,v) SELECT 'A7 quatre créneaux de 45 min collés (09:00 09:45 10:30 11:15)', string_agg(pg_temp.hm(starts_at), ' ' ORDER BY starts_at) FROM public.appointment_slots((SELECT coach FROM ids));
SELECT pg_temp.try('A8 créneaux d''un coach qui n''est pas le sien (42501)', format('SELECT * FROM public.appointment_slots(%L)', (SELECT co_coach FROM ids)));

-- ===== Proposer =====
SELECT pg_temp.try('B1 l''athlète ne propose pas pour un autre (42501)', format('SELECT public.appointment_propose(%L, %L, 45, ''x'', ''Europe/Paris'', ''lien'')', (SELECT other FROM ids), pg_temp.at(3, '09:30')));
SELECT pg_temp.try('B2 écriture directe refusée (42501)', format('INSERT INTO appointments(coach_id, athlete_id, title, starts_at, ends_at, timezone, status, video_mode) SELECT coach, athlete, ''x'', now(), now() + interval ''1 hour'', ''UTC'', ''confirme'', ''lien'' FROM ids'));
SELECT pg_temp.me(co_coach) FROM ids;
SELECT pg_temp.try('B3 un coach étranger ne propose pas (42501)', format('SELECT public.appointment_propose(%L, %L, 45, ''x'', ''Europe/Paris'', ''lien'')', (SELECT athlete FROM ids), pg_temp.at(3, '09:30')));
SELECT pg_temp.me(coach) FROM ids;
SELECT pg_temp.try('B4 heure passée (RDV04)', format('SELECT public.appointment_propose(%L, now() - interval ''1 hour'', 45, ''x'', ''Europe/Paris'', ''lien'')', (SELECT athlete FROM ids)));
SELECT public.appointment_propose((SELECT athlete FROM ids), pg_temp.at(3, '09:30'), 45, 'Point hebdo', 'Europe/Paris', 'lien', 'https://visio.example.invalid/x', 'Prépare tes questions');
RESET ROLE;
CREATE TEMP TABLE rdv ON COMMIT DROP AS SELECT id AS a FROM appointments;
GRANT ALL ON rdv TO authenticated;
SET LOCAL ROLE authenticated;
INSERT INTO r(k,v) SELECT 'B5 proposé (propose)', status FROM appointments;
INSERT INTO r(k,v) SELECT 'B6 conflit signalé au coach (1)', count(*)::text FROM public.appointment_conflicts(pg_temp.at(3, '10:00'), 45);
SELECT pg_temp.try('B7 le coach peut quand même proposer par-dessus (ok)', format('SELECT public.appointment_propose(%L, %L, 45, ''Point'', ''Europe/Paris'', ''telephone'')', (SELECT other FROM ids), pg_temp.at(3, '10:00')));
SELECT pg_temp.try('B8 le coach ne répond pas à la place de l''athlète (42501)', format('SELECT public.appointment_accept(%L)', (SELECT a FROM rdv)));

-- ===== Lecture =====
SELECT pg_temp.me(other) FROM ids;
INSERT INTO r(k,v) SELECT 'C1 un athlète ne voit que les siens (1)', count(*)::text FROM appointments;
INSERT INTO r(k,v) SELECT 'C2 il ne lit pas l''historique des autres (0)', count(*)::text FROM appointment_history WHERE appointment_id = (SELECT a FROM rdv);
SELECT pg_temp.try('C3 il ne répond pas pour un autre (42501)', format('SELECT public.appointment_accept(%L)', (SELECT a FROM rdv)));
SELECT pg_temp.try('C4 il n''annule pas pour un autre (42501)', format('SELECT public.appointment_cancel(%L)', (SELECT a FROM rdv)));
SELECT pg_temp.me(co_coach) FROM ids;
INSERT INTO r(k,v) SELECT 'C5 coach étranger : rien (0)', count(*)::text FROM appointments;
RESET ROLE;
INSERT INTO athlete_co_coaches(athlete_id, co_coach_id, added_by_role) SELECT athlete, co_coach, 'coach' FROM ids;
SET LOCAL ROLE authenticated;
INSERT INTO r(k,v) SELECT 'C6 co-coach : le rendez-vous de cet athlète (1)', count(*)::text FROM appointments;
SET LOCAL ROLE anon;
SELECT pg_temp.try('C7 anonyme refusé (42501)', 'SELECT * FROM appointments');
SELECT pg_temp.try('C8 anonyme : créneaux refusés (42501)', format('SELECT * FROM public.appointment_slots(%L)', (SELECT coach FROM ids)));
SET LOCAL ROLE authenticated;
SELECT pg_temp.try('C9 fonction interne fermée (42501)', format('SELECT * FROM public._coach_busy(%L, now(), now() + interval ''9 days'')', (SELECT coach FROM ids)));

-- ===== Répondre =====
SELECT pg_temp.me(athlete) FROM ids;
INSERT INTO r(k,v) SELECT 'D2 créneaux entre 9:30 (la sienne, ignorée) et l''autre proposition de 10:00 (09:00 10:45)', string_agg(pg_temp.hm(starts_at), ' ' ORDER BY starts_at) FROM public.appointment_slots(NULL, (SELECT a FROM rdv));
SELECT public.appointment_accept((SELECT a FROM rdv));
SELECT pg_temp.try('D3 accepter deux fois ne casse rien (ok)', format('SELECT public.appointment_accept(%L)', (SELECT a FROM rdv)));
INSERT INTO r(k,v) SELECT 'D4 confirmé (confirme)', status FROM appointments WHERE id = (SELECT a FROM rdv);
SELECT pg_temp.me(other) FROM ids;
SELECT pg_temp.try('D5 deuxième athlète sur la même plage (RDV01)', 'SELECT public.appointment_accept((SELECT id FROM appointments))');
SELECT pg_temp.try('D6 créneau inventé (RDV01)', format('SELECT public.appointment_pick((SELECT id FROM appointments), %L)', pg_temp.at(3, '14:00')));
INSERT INTO r(k,v) SELECT 'D7 créneaux du deuxième, après 9:30-10:15 (10:15 11:00)', string_agg(pg_temp.hm(starts_at), ' ' ORDER BY starts_at) FROM public.appointment_slots(NULL, (SELECT id FROM appointments));
SELECT public.appointment_pick((SELECT id FROM appointments), pg_temp.at(3, '10:15'));
INSERT INTO r(k,v) SELECT 'D8 créneau choisi : confirmé aussitôt (confirme 10:15 11:00)', status || ' ' || pg_temp.hm(starts_at) || ' ' || pg_temp.hm(ends_at) FROM appointments;
RESET ROLE;
SELECT pg_temp.try('D9 la base refuse deux confirmés superposés (23P01)', format('UPDATE appointments SET starts_at = %L, ends_at = %L WHERE id = %L', pg_temp.at(3, '10:30'), pg_temp.at(3, '11:15'), (SELECT a FROM rdv)));
SET LOCAL ROLE authenticated;
SELECT public.appointment_book((SELECT coach FROM ids), pg_temp.at(3, '11:00'));
INSERT INTO r(k,v) SELECT 'D10 réservé depuis le « + » (2)', count(*)::text FROM appointments WHERE status = 'confirme';
SELECT pg_temp.try('D11 même créneau une deuxième fois (RDV01)', format('SELECT public.appointment_book(%L, %L)', (SELECT coach FROM ids), pg_temp.at(3, '11:00')));
SELECT pg_temp.me(athlete) FROM ids;
SELECT public.appointment_decline((SELECT a FROM rdv), 'Je suis en déplacement');
INSERT INTO r(k,v) SELECT 'D12 à recaler, avec le mot (refuse Je suis en déplacement)', status || ' ' || reply_note FROM appointments WHERE id = (SELECT a FROM rdv);

-- ===== Coach : déplacer, annuler =====
SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_update((SELECT a FROM rdv), pg_temp.at(4, '18:00'), 30, 'Point hebdo', 'telephone');
INSERT INTO r(k,v) SELECT 'E1 déplacé : à confirmer de nouveau (propose 18:00)', status || ' ' || pg_temp.hm(starts_at) FROM appointments WHERE id = (SELECT a FROM rdv);
SELECT pg_temp.me(athlete) FROM ids;
SELECT public.appointment_accept((SELECT a FROM rdv));
SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_update((SELECT a FROM rdv), pg_temp.at(4, '18:00'), 30, 'Bilan', 'telephone');
INSERT INTO r(k,v) SELECT 'E2 titre seul : reste confirmé (confirme)', status FROM appointments WHERE id = (SELECT a FROM rdv);
INSERT INTO r(k,v) SELECT 'E3 historique : ancien créneau gardé (09:30)', pg_temp.hm(old_starts_at) FROM appointment_history WHERE appointment_id = (SELECT a FROM rdv) AND action = 'deplace';
INSERT INTO r(k,v) SELECT 'E4 historique dans l''ordre (propose accepte refuse deplace accepte)', string_agg(action, ' ' ORDER BY created_at) FROM appointment_history WHERE appointment_id = (SELECT a FROM rdv);
SELECT public.appointment_cancel((SELECT a FROM rdv));
SELECT pg_temp.me(athlete) FROM ids;
SELECT pg_temp.try('E5 répondre à un rendez-vous annulé (RDV02)', format('SELECT public.appointment_accept(%L)', (SELECT a FROM rdv)));

-- ===== Séries, changement d'heure =====
RESET ROLE;
DELETE FROM appointments;
INSERT INTO appointment_series(coach_id, athlete_id, title, first_day, local_time, timezone, duration_min, video_mode)
SELECT coach, athlete, 'Point hebdo', DATE '2030-03-23', '10:00', 'Europe/Paris', 45, 'telephone' FROM ids;
SELECT public.appointments_tick('2030-03-22 08:00+00');
SELECT public.appointments_tick('2030-03-22 09:00+00');
INSERT INTO r(k,v) SELECT 'F1 première semaine, une seule fois (1)', count(*)::text FROM appointments;
SELECT public.appointments_tick('2030-03-24 09:00+00');
INSERT INTO r(k,v) SELECT 'F2 passé, puis la suivante (passe 10:00, propose 10:00)', string_agg(status || ' ' || pg_temp.hm(starts_at), ', ' ORDER BY starts_at) FROM appointments;
SELECT public.appointments_tick('2030-04-01 09:00+00');
INSERT INTO r(k,v) SELECT 'F3 heure de Paris stable après le changement d''heure (09:00 09:00 08:00)', string_agg(to_char(starts_at AT TIME ZONE 'UTC', 'HH24:MI'), ' ' ORDER BY starts_at) FROM appointments;
SET LOCAL ROLE authenticated;
SELECT pg_temp.me(other) FROM ids;
SELECT pg_temp.try('F4 un autre athlète n''arrête pas la série (42501)', format('SELECT public.appointment_series_stop(%L)', (SELECT gen_random_uuid())));
SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_series_stop((SELECT id FROM appointment_series));
RESET ROLE;
SELECT public.appointments_tick('2030-04-08 09:00+00');
INSERT INTO r(k,v) SELECT 'F5 série arrêtée : plus de nouvelle date (3)', count(*)::text FROM appointments;
DELETE FROM appointments; DELETE FROM appointment_series;

-- ===== Fin du suivi =====
SET LOCAL ROLE authenticated;
SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_propose((SELECT athlete FROM ids), pg_temp.at(5, '10:00'), 45, 'Point', 'Europe/Paris', 'lien', NULL, NULL, true);
SELECT pg_temp.me(co_coach) FROM ids;
SELECT public.appointment_propose((SELECT athlete FROM ids), pg_temp.at(5, '12:00'), 45, 'Prépa', 'Europe/Paris', 'lien');
RESET ROLE;
DELETE FROM athlete_co_coaches WHERE athlete_id = (SELECT athlete FROM ids);
INSERT INTO r(k,v) SELECT 'G1 co-coach parti : seul le sien tombe (annule 12:00)', string_agg(status || ' ' || pg_temp.hm(starts_at), ', ') FROM appointments WHERE status = 'annule';

-- ===== Notifications =====
CREATE FUNCTION pg_temp.due(p timestamptz) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg((parts->>'for') || ':' || (parts->>'what') || ':' || coalesce(parts->>'name', '?'), ', ' ORDER BY parts->>'for'), 'rien')
    FROM public.notification_claim_due_appointments(p) $$;
DELETE FROM appointments; DELETE FROM appointment_series;
INSERT INTO push_subscriptions(user_id, endpoint, p256dh, auth, platform)
SELECT x, 'https://push.example.invalid/' || x, 'k', 'a', 'ios' FROM ids, unnest(ARRAY[athlete, coach]) x;
SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_propose((SELECT athlete FROM ids), pg_temp.at(5, '10:00'), 45, 'Point', 'Europe/Paris', 'lien');
UPDATE appointments SET proposed_at = pg_temp.at(0, '11:00');
UPDATE appointment_history SET created_at = pg_temp.at(0, '11:00');
INSERT INTO r(k,v) SELECT 'H1 rien la nuit (rien)', pg_temp.due(pg_temp.at(0, '23:00'));
INSERT INTO r(k,v) SELECT 'H2 proposition (athlete:propose:Coach)', pg_temp.due(pg_temp.at(0, '12:00'));
INSERT INTO r(k,v) SELECT 'H3 une seule fois (rien)', pg_temp.due(pg_temp.at(0, '12:15'));
INSERT INTO r(k,v) SELECT 'H4 relance après 24 h (athlete:relance:Coach)', pg_temp.due(pg_temp.at(1, '11:15'));
INSERT INTO r(k,v) SELECT 'H5 pas de deuxième relance (rien)', pg_temp.due(pg_temp.at(2, '11:15'));
INSERT INTO r(k,v) SELECT 'H6 48 h avant, sans réponse : le coach (coach:sans_reponse:Léa)', pg_temp.due(pg_temp.at(3, '10:15'));
SELECT pg_temp.me(athlete) FROM ids;
SELECT public.appointment_accept((SELECT id FROM appointments));
UPDATE appointment_history SET created_at = pg_temp.at(3, '11:00') WHERE action = 'accepte';
INSERT INTO r(k,v) SELECT 'H7 réponse au coach (coach:accepte:Léa)', pg_temp.due(pg_temp.at(3, '11:15'));
INSERT INTO r(k,v) SELECT 'H8 rappel une heure avant (athlete:rappel:Coach)', pg_temp.due(pg_temp.at(5, '09:15'));
INSERT INTO r(k,v) SELECT 'H9 un seul rappel (rien)', pg_temp.due(pg_temp.at(5, '09:30'));
SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_cancel((SELECT id FROM appointments));
UPDATE appointment_history SET created_at = pg_temp.at(4, '11:00') WHERE action = 'annule';
INSERT INTO notification_settings(user_id, appointments) SELECT athlete, false FROM ids;
INSERT INTO r(k,v) SELECT 'H10 rendez-vous coupés dans les réglages (rien)', pg_temp.due(pg_temp.at(4, '12:00'));
SET LOCAL ROLE authenticated;
SELECT pg_temp.try('H11 calcul des envois par un utilisateur (42501)', 'SELECT * FROM public.notification_claim_due_appointments()');
SELECT pg_temp.try('H12 passage horaire par un utilisateur (42501)', 'SELECT public.appointments_tick()');
RESET ROLE;

SELECT k, v FROM r ORDER BY n;
ROLLBACK;
