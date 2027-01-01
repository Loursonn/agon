-- Tests du point hebdo (migration 20261231200000) : rythme, pause, reprise, droits,
-- heure habituelle réservée. Toujours annulé (ROLLBACK final).
-- Lancement : supabase db query --linked -f supabase/tests/point_hebdo.sql (agon-test).
-- Chaque ligne k → v : la valeur attendue est dans le libellé.

BEGIN;
CREATE TEMP TABLE r(n serial, k text, v text) ON COMMIT DROP;
GRANT ALL ON r TO authenticated, anon; GRANT ALL ON SEQUENCE r_n_seq TO authenticated, anon;
CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach,
  (SELECT p.id FROM profiles p WHERE p.role = 'athlete' AND p.id <> a.id ORDER BY p.created_at LIMIT 1) AS other,
  (SELECT p.id FROM profiles p WHERE p.role IN ('coach','coach_athlete') AND p.id <> a.coach_id AND NOT p.is_admin ORDER BY p.created_at LIMIT 1) AS co_coach,
  (now() AT TIME ZONE 'Europe/Paris')::date AS d
FROM profiles a WHERE a.role = 'athlete' AND a.coach_id IS NOT NULL AND a.coach_id <> a.id ORDER BY a.created_at LIMIT 1;
GRANT SELECT ON ids TO authenticated, anon;
INSERT INTO r(k,v) SELECT '00 jeu de test complet (true)', (athlete IS NOT NULL AND other IS NOT NULL AND co_coach IS NOT NULL)::text FROM ids;

DELETE FROM appointments; DELETE FROM appointment_series; DELETE FROM coach_booking_settings; DELETE FROM calendar_connections; DELETE FROM calendar_busy;
DELETE FROM athlete_co_coaches WHERE athlete_id IN (SELECT athlete FROM ids UNION SELECT other FROM ids);
UPDATE profiles SET coach_id = (SELECT coach FROM ids) WHERE id = (SELECT other FROM ids);

CREATE FUNCTION pg_temp.me(p uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true) $$;
CREATE FUNCTION pg_temp.try(label text, q text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; INSERT INTO r(k,v) VALUES (label, 'ok');
EXCEPTION WHEN OTHERS THEN INSERT INTO r(k,v) VALUES (label, SQLSTATE); END $$;
CREATE FUNCTION pg_temp.save(p_series uuid, n int, t time, weeks int DEFAULT 1, lead int DEFAULT 7, who text DEFAULT 'athlete') RETURNS uuid LANGUAGE sql AS $$
  SELECT public.appointment_series_save(p_series, CASE WHEN who = 'other' THEN i.other ELSE i.athlete END, i.d + n, t, 45, weeks, lead, 'Point hebdo', 'Europe/Paris', 'telephone') FROM ids i $$;
-- Jours (écart avec aujourd'hui) des dates d'une série, et leur état.
CREATE FUNCTION pg_temp.days(p_status text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg((series_day - (SELECT d FROM ids))::text, ' ' ORDER BY series_day), 'aucune') FROM appointments WHERE status = p_status $$;
CREATE FUNCTION pg_temp.tick(n int) RETURNS void LANGUAGE sql AS $$
  SELECT public._appointment_series_fill((((SELECT d FROM ids) + n) + time '12:00') AT TIME ZONE 'Europe/Paris') $$;

-- ===== Rythme =====
INSERT INTO r(k,v) SELECT 'A1 prochaine date : départ, puis le pas (2030-01-05 2030-01-05 2030-01-19 2030-02-02)', concat_ws(' ',
  public._series_next_day('2030-01-05', 2, NULL), public._series_next_day('2030-01-05', 2, '2030-01-01'),
  public._series_next_day('2030-01-05', 2, '2030-01-05'), public._series_next_day('2030-01-05', 2, '2030-01-19'));
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
SELECT pg_temp.save(NULL, 10, '10:00');
INSERT INTO r(k,v) SELECT 'A2 à 10 jours : rien encore (0)', count(*)::text FROM appointments;
RESET ROLE; SELECT pg_temp.tick(4);
INSERT INTO r(k,v) SELECT 'A3 sept jours avant : proposé (10)', pg_temp.days('propose');
SELECT pg_temp.tick(11);
INSERT INTO r(k,v) SELECT 'A4 semaine suivante, même si la première attend (10 17)', pg_temp.days('propose');
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
SELECT pg_temp.save((SELECT id FROM appointment_series), 19, '18:00', 2, 14);
RESET ROLE; SELECT pg_temp.tick(18); SELECT pg_temp.tick(20);
INSERT INTO r(k,v) SELECT 'A5 autre jour, toutes les deux semaines, 14 jours avant (10 17 19 33)', pg_temp.days('propose');
INSERT INTO r(k,v) SELECT 'A6 les dates déjà proposées gardent leur heure (10:00 10:00 18:00 18:00)', string_agg(to_char(starts_at AT TIME ZONE 'Europe/Paris', 'HH24:MI'), ' ' ORDER BY starts_at) FROM appointments;
-- L'athlète déplace une semaine : la suivante revient à l'heure habituelle.
UPDATE appointments SET starts_at = starts_at + interval '2 days 3 hours', ends_at = ends_at + interval '2 days 3 hours' WHERE series_day = (SELECT d + 33 FROM ids);
SELECT pg_temp.tick(34);
INSERT INTO r(k,v) SELECT 'A7 semaine déplacée, la suivante au créneau habituel (47 18:00)', (series_day - (SELECT d FROM ids)) || ' ' || to_char(starts_at AT TIME ZONE 'Europe/Paris', 'HH24:MI') FROM appointments ORDER BY series_day DESC LIMIT 1;
DELETE FROM appointments; DELETE FROM appointment_series;

-- ===== Pause et reprise =====
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
SELECT pg_temp.save(NULL, 2, '10:00', 1, 14);
INSERT INTO r(k,v) SELECT 'B1 départ (2 9)', pg_temp.days('propose');
SELECT pg_temp.me(athlete) FROM ids;
SELECT public.appointment_accept((SELECT id FROM appointments ORDER BY starts_at LIMIT 1));
SELECT pg_temp.me(coach) FROM ids;
INSERT INTO r(k,v) SELECT 'B2 pause sans date : une date retirée (1)', public.appointment_series_pause((SELECT id FROM appointment_series))::text;
INSERT INTO r(k,v) SELECT 'B3 le confirmé reste (2)', pg_temp.days('confirme');
INSERT INTO r(k,v) SELECT 'B4 l''autre est annulé (9)', pg_temp.days('annule');
RESET ROLE;
INSERT INTO r(k,v) SELECT 'B5 jamais annoncé : aucun message (0)', count(*)::text FROM appointment_history h JOIN appointments a ON a.id = h.appointment_id WHERE a.status = 'annule' AND h.notify_id IS NOT NULL AND h.notified_at IS NULL;
SELECT pg_temp.tick(30);
INSERT INTO r(k,v) SELECT 'B6 en pause : rien ne part (aucune)', pg_temp.days('propose');
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_series_pause((SELECT id FROM appointment_series), (SELECT d + 20 FROM ids));
RESET ROLE; SELECT pg_temp.tick(8);
INSERT INTO r(k,v) SELECT 'B7 reprise datée : pas avant (aucune)', pg_temp.days('propose');
SELECT pg_temp.tick(10);
INSERT INTO r(k,v) SELECT 'B8 première date après la reprise, 14 jours avant (23)', pg_temp.days('propose');
DELETE FROM appointments WHERE status = 'propose';
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
SELECT pg_temp.try('B9 reprise dans le passé (RDV04)', format('SELECT public.appointment_series_pause(%L, %L)', (SELECT id FROM appointment_series), (SELECT d FROM ids)));
SELECT public.appointment_series_resume((SELECT id FROM appointment_series));
INSERT INTO r(k,v) SELECT 'B10 reprise tout de suite (true)', (paused_until IS NULL)::text FROM appointment_series;
RESET ROLE; UPDATE appointments SET status = 'propose' WHERE status = 'annule'; UPDATE appointment_history SET notified_at = now();
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_series_pause((SELECT id FROM appointment_series));
RESET ROLE;
INSERT INTO r(k,v) SELECT 'B11 déjà annoncé : l''athlète est prévenu (1)', count(*)::text FROM appointment_history WHERE action = 'annule' AND notify_id = (SELECT athlete FROM ids);

-- ===== Droits et réglages refusés =====
SET LOCAL ROLE authenticated; SELECT pg_temp.me(co_coach) FROM ids;
SELECT pg_temp.try('C1 un coach étranger ne règle pas (42501)', format('SELECT pg_temp.save(%L, 3, ''10:00'')', (SELECT gen_random_uuid())));
SELECT pg_temp.try('C2 un coach étranger ne crée pas (42501)', 'SELECT pg_temp.save(NULL, 3, ''10:00'')');
RESET ROLE; CREATE TEMP TABLE ser ON COMMIT DROP AS SELECT id FROM appointment_series; GRANT SELECT ON ser TO authenticated;
SET LOCAL ROLE authenticated; SELECT pg_temp.me(athlete) FROM ids;
SELECT pg_temp.try('C3 l''athlète ne règle pas (42501)', 'SELECT pg_temp.save((SELECT id FROM ser), 3, ''10:00'')');
SELECT pg_temp.try('C4 l''athlète ne met pas en pause (42501)', 'SELECT public.appointment_series_pause((SELECT id FROM ser))');
SELECT pg_temp.try('C5 écriture directe refusée (42501)', 'UPDATE appointment_series SET paused_until = NULL');
SELECT pg_temp.me(co_coach) FROM ids;
SELECT pg_temp.try('C6 pause par un coach étranger (42501)', 'SELECT public.appointment_series_pause((SELECT id FROM ser))');
RESET ROLE; INSERT INTO athlete_co_coaches(athlete_id, co_coach_id, added_by_role) SELECT athlete, co_coach, 'coach' FROM ids;
SET LOCAL ROLE authenticated; SELECT pg_temp.me(co_coach) FROM ids;
SELECT pg_temp.try('C7 le co-coach reprend (ok)', 'SELECT public.appointment_series_resume((SELECT id FROM ser))');
SELECT pg_temp.me(coach) FROM ids;
SELECT pg_temp.try('C8 heure passée (RDV04)', 'SELECT pg_temp.save(NULL, -1, ''10:00'')');
SELECT pg_temp.try('C9 fréquence hors limites (23514)', 'SELECT pg_temp.save(NULL, 3, ''10:00'', 9)');
SELECT pg_temp.try('C10 titre vide (23514)', format('SELECT public.appointment_series_save(NULL, %L, current_date + 3, ''10:00'', 45, 1, 7, '' '', ''Europe/Paris'', ''lien'')', (SELECT athlete FROM ids)));
SELECT pg_temp.try('C11 lien sans https (23514)', format('SELECT public.appointment_series_save(NULL, %L, current_date + 3, ''10:00'', 45, 1, 7, ''x'', ''Europe/Paris'', ''lien'', ''javascript:x'')', (SELECT athlete FROM ids)));
RESET ROLE; UPDATE appointment_series SET calendar_event_id = 'maitre';
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
SELECT pg_temp.try('C12 série de l''agenda : heure fixée là-bas (RDV06)', 'SELECT pg_temp.save((SELECT id FROM ser), 9, ''11:00'')');
SELECT pg_temp.try('C13 série de l''agenda : autre jour refusé (RDV06)', 'SELECT pg_temp.save((SELECT id FROM ser), 10, ''10:00'')');
SELECT pg_temp.try('C14 série de l''agenda : délai réglable (ok)', 'SELECT pg_temp.save((SELECT id FROM ser), 9, ''10:00'', 1, 3)');
RESET ROLE; DELETE FROM appointments; DELETE FROM appointment_series;

-- ===== Heure habituelle réservée =====
INSERT INTO coach_booking_settings(coach_id, open, hours, horizon_days, min_notice_min)
SELECT coach, true, jsonb_build_array(jsonb_build_object('dow', extract(isodow FROM d + 12)::int - 1, 'start', '10:00', 'end', '11:30')), 13, 0 FROM ids;
SET LOCAL ROLE authenticated; SELECT pg_temp.me(coach) FROM ids;
SELECT pg_temp.save(NULL, 12, '10:00');
SELECT pg_temp.me(other) FROM ids;
CREATE FUNCTION pg_temp.free() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(to_char(starts_at AT TIME ZONE 'Europe/Paris', 'HH24:MI'), ' ' ORDER BY starts_at), 'aucun')
    FROM public.appointment_slots((SELECT coach FROM ids)) WHERE (starts_at AT TIME ZONE 'Europe/Paris')::date = (SELECT d + 12 FROM ids) $$;
INSERT INTO r(k,v) SELECT 'D1 pas encore proposé, mais pas offert à un autre (10:45)', pg_temp.free();
SELECT pg_temp.me(coach) FROM ids;
INSERT INTO r(k,v) SELECT 'D2 conflit annoncé au coach (habituel)', status FROM public.appointment_conflicts(((SELECT d + 12 FROM ids) + time '10:15') AT TIME ZONE 'Europe/Paris', 30);
SELECT public.appointment_series_pause((SELECT id FROM appointment_series));
SELECT pg_temp.me(other) FROM ids;
INSERT INTO r(k,v) SELECT 'D3 en pause : l''heure est libre (10:00 10:45)', pg_temp.free();
SELECT pg_temp.me(coach) FROM ids;
SELECT public.appointment_series_resume((SELECT id FROM appointment_series));
RESET ROLE; SELECT pg_temp.tick(6);
INSERT INTO r(k,v) SELECT 'D4 proposé : compté une seule fois (1)', count(*)::text FROM public._coach_busy((SELECT coach FROM ids), ((SELECT d + 12 FROM ids) + time '10:00') AT TIME ZONE 'Europe/Paris', ((SELECT d + 12 FROM ids) + time '10:45') AT TIME ZONE 'Europe/Paris');

RESET ROLE;
SELECT k, v FROM r ORDER BY n;
ROLLBACK;
