/*
  Rendez-vous coach / athlète (demande d'Hugo, 31/12/2026). Lot 1 : Agon seul.
  Conception : docs/RENDEZ_VOUS.md. Tests : supabase/tests/appointments.sql.

    coach_booking_settings  disponibilités d'un coach (une ligne par coach)
    appointment_series      « répéter chaque semaine »
    appointments            un rendez-vous, une date
    appointment_history     qui a fait quoi, quand, ancien créneau ; sert aussi
                            de file d'attente aux notifications

  Lecture : l'athlète (les siens), ses coachs (is_coach_of). Écriture : par RPC
  seulement. Deux rendez-vous confirmés d'un même coach ne se chevauchent
  jamais : contrainte d'exclusion, pas un contrôle d'écran.
  L'athlète reçoit des heures libres, jamais ce qui occupe les autres.

  Additif : le client et l'Edge Function déjà en ligne l'ignorent.
  Ordre de mise en prod : cette migration, notifications-dispatch, le client.
*/

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- ─────────────────────────────── Tables ───────────────────────────────

-- [{"dow": 0..6 (0 = lundi), "start": "HH:MM", "end": "HH:MM"}]
CREATE OR REPLACE FUNCTION public._valid_booking_hours(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN jsonb_typeof(p) IS DISTINCT FROM 'array' OR jsonb_array_length(p) > 28 THEN false
    ELSE NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(p) h
       WHERE NOT coalesce(
         h ->> 'dow' ~ '^[0-6]$'
         AND h ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         AND h ->> 'end'   ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         AND h ->> 'start' < h ->> 'end', false)) END;
$$;

CREATE TABLE IF NOT EXISTS public.coach_booking_settings (
  coach_id       uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  open           boolean NOT NULL DEFAULT false,
  hours          jsonb NOT NULL DEFAULT '[]'::jsonb,
  duration_min   smallint NOT NULL DEFAULT 45,
  buffer_min     smallint NOT NULL DEFAULT 0,
  min_notice_min integer NOT NULL DEFAULT 240,
  horizon_days   smallint NOT NULL DEFAULT 14,
  timezone       text NOT NULL DEFAULT 'Europe/Paris',
  video_mode     text NOT NULL DEFAULT 'lien',
  video_url      text,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coach_booking_settings_hours_check CHECK (public._valid_booking_hours(hours)),
  CONSTRAINT coach_booking_settings_duration_check CHECK (duration_min BETWEEN 10 AND 240),
  CONSTRAINT coach_booking_settings_buffer_check CHECK (buffer_min BETWEEN 0 AND 120),
  CONSTRAINT coach_booking_settings_notice_check CHECK (min_notice_min BETWEEN 0 AND 20160),
  CONSTRAINT coach_booking_settings_horizon_check CHECK (horizon_days BETWEEN 1 AND 90),
  CONSTRAINT coach_booking_settings_timezone_check CHECK (length(timezone) BETWEEN 1 AND 64),
  CONSTRAINT coach_booking_settings_video_mode_check CHECK (video_mode IN ('lien', 'telephone', 'meet')),
  CONSTRAINT coach_booking_settings_video_url_check CHECK (video_url ~ '^https://[^[:space:]]+$' AND length(video_url) <= 500)
);
COMMENT ON TABLE public.coach_booking_settings IS 'Disponibilités du coach pour les rendez-vous. Pas de ligne, ou open = false : ses athlètes ne choisissent aucun créneau.';

CREATE TABLE IF NOT EXISTS public.appointment_series (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  athlete_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title          text NOT NULL,
  first_day      date NOT NULL,
  local_time     time NOT NULL,
  timezone       text NOT NULL,
  duration_min   smallint NOT NULL,
  video_mode     text NOT NULL,
  video_url      text,
  note           text,
  interval_weeks smallint NOT NULL DEFAULT 1,
  lead_days      smallint NOT NULL DEFAULT 7,
  active         boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT appointment_series_interval_check CHECK (interval_weeks BETWEEN 1 AND 8),
  CONSTRAINT appointment_series_lead_check CHECK (lead_days BETWEEN 1 AND 28),
  CONSTRAINT appointment_series_people_check CHECK (coach_id <> athlete_id)
);
CREATE INDEX IF NOT EXISTS appointment_series_athlete_idx ON public.appointment_series (athlete_id);
CREATE INDEX IF NOT EXISTS appointment_series_coach_idx ON public.appointment_series (coach_id);
COMMENT ON TABLE public.appointment_series IS 'Rendez-vous répété. Chaque date est une ligne d''appointments, proposée lead_days avant : répondre à une semaine ne touche pas les autres.';

CREATE TABLE IF NOT EXISTS public.appointments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  athlete_id      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  series_id       uuid REFERENCES public.appointment_series(id) ON DELETE SET NULL,
  series_day      date,
  title           text NOT NULL,
  starts_at       timestamptz NOT NULL,
  ends_at         timestamptz NOT NULL,
  timezone        text NOT NULL,
  status          text NOT NULL,
  video_mode      text NOT NULL,
  video_url       text,
  note            text,
  reply_note      text,
  proposed_at     timestamptz NOT NULL DEFAULT now(),
  responded_at    timestamptz,
  nudged_at       timestamptz,
  coach_warned_at timestamptz,
  reminded_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT appointments_people_check CHECK (coach_id <> athlete_id),
  CONSTRAINT appointments_title_check CHECK (length(btrim(title)) BETWEEN 1 AND 80),
  CONSTRAINT appointments_duration_check CHECK (ends_at - starts_at BETWEEN interval '10 minutes' AND interval '4 hours'),
  CONSTRAINT appointments_status_check CHECK (status IN ('propose', 'confirme', 'refuse', 'annule', 'passe')),
  CONSTRAINT appointments_video_mode_check CHECK (video_mode IN ('lien', 'telephone', 'meet')),
  CONSTRAINT appointments_video_url_check CHECK (video_url ~ '^https://[^[:space:]]+$' AND length(video_url) <= 500),
  CONSTRAINT appointments_note_check CHECK (length(note) <= 500 AND length(reply_note) <= 500),
  CONSTRAINT appointments_series_day_key UNIQUE (series_id, series_day)
);
-- Un coach n'a jamais deux rendez-vous confirmés en même temps.
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_no_overlap;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_no_overlap
  EXCLUDE USING gist (coach_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status = 'confirme');
CREATE INDEX IF NOT EXISTS appointments_athlete_idx ON public.appointments (athlete_id, starts_at);
CREATE INDEX IF NOT EXISTS appointments_coach_idx ON public.appointments (coach_id, starts_at);
COMMENT ON TABLE public.appointments IS 'Rendez-vous coach / athlète. Écrit par RPC seulement (appointment_*). refuse = à recaler.';

CREATE TABLE IF NOT EXISTS public.appointment_history (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  athlete_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action         text NOT NULL,
  old_starts_at  timestamptz,
  starts_at      timestamptz NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT clock_timestamp(),
  notify_id      uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  notified_at    timestamptz,
  CONSTRAINT appointment_history_action_check CHECK (action IN
    ('propose', 'accepte', 'refuse', 'choisit', 'reserve', 'deplace', 'annule', 'passe'))
);
CREATE INDEX IF NOT EXISTS appointment_history_appointment_idx ON public.appointment_history (appointment_id, created_at);
CREATE INDEX IF NOT EXISTS appointment_history_athlete_idx ON public.appointment_history (athlete_id);
CREATE INDEX IF NOT EXISTS appointment_history_actor_idx ON public.appointment_history (actor_id);
CREATE INDEX IF NOT EXISTS appointment_history_pending_idx ON public.appointment_history (notify_id) WHERE notified_at IS NULL;
COMMENT ON TABLE public.appointment_history IS 'Journal d''un rendez-vous. actor_id nul = Agon. notify_id = personne à prévenir, notified_at = pris en charge.';

ALTER TABLE public.notification_settings
  ADD COLUMN IF NOT EXISTS appointments boolean NOT NULL DEFAULT true;

-- ─────────────────────────────── Droits ───────────────────────────────

ALTER TABLE public.coach_booking_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_series     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_history    ENABLE ROW LEVEL SECURITY;

-- Réglages personnels du coach : ni co-coach, ni athlète.
DROP POLICY IF EXISTS coach_booking_settings_own ON public.coach_booking_settings;
CREATE POLICY coach_booking_settings_own ON public.coach_booking_settings FOR ALL TO authenticated
  USING (coach_id = (SELECT auth.uid()))
  WITH CHECK (coach_id = (SELECT auth.uid()) AND (SELECT public.i_am_coach()));

DROP POLICY IF EXISTS appointments_select ON public.appointments;
CREATE POLICY appointments_select ON public.appointments FOR SELECT TO authenticated
  USING (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));
DROP POLICY IF EXISTS appointment_series_select ON public.appointment_series;
CREATE POLICY appointment_series_select ON public.appointment_series FOR SELECT TO authenticated
  USING (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));
DROP POLICY IF EXISTS appointment_history_select ON public.appointment_history;
CREATE POLICY appointment_history_select ON public.appointment_history FOR SELECT TO authenticated
  USING (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));

REVOKE ALL ON public.coach_booking_settings, public.appointment_series, public.appointments, public.appointment_history FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.coach_booking_settings TO authenticated;
GRANT SELECT ON public.appointment_series, public.appointments, public.appointment_history TO authenticated;
GRANT ALL ON public.coach_booking_settings, public.appointment_series, public.appointments, public.appointment_history TO service_role;

-- ─────────────────────────── Fonctions internes ───────────────────────────

CREATE OR REPLACE FUNCTION public._coach_follows(p_coach uuid, p_athlete uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_coach <> p_athlete AND (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = p_athlete AND coach_id = p_coach)
    OR EXISTS (SELECT 1 FROM public.athlete_co_coaches WHERE athlete_id = p_athlete AND co_coach_id = p_coach));
$$;

/*
  Ce qui occupe un coach. Seul endroit à compléter pour ajouter un agenda
  extérieur (lot 2) : créneaux libres, conflits et réponses passent tous par ici.
*/
CREATE OR REPLACE FUNCTION public._coach_busy(p_coach uuid, p_from timestamptz, p_to timestamptz, p_exclude uuid DEFAULT NULL)
RETURNS TABLE (busy_from timestamptz, busy_to timestamptz, status text, athlete_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.starts_at, a.ends_at, a.status, a.athlete_id
    FROM public.appointments a
   WHERE a.coach_id = p_coach AND a.status IN ('propose', 'confirme')
     AND a.starts_at < p_to AND a.ends_at > p_from
     AND a.id IS DISTINCT FROM p_exclude;
$$;

/*
  Créneaux libres dans les plages du coach. Chaque plage se remplit depuis son
  début ; après un rendez-vous, on reprend dès sa fin (plus la pause) : pas de trou.
*/
CREATE OR REPLACE FUNCTION public._free_slots(p_coach uuid, p_minutes integer, p_exclude uuid, p_now timestamptz)
RETURNS TABLE (starts_at timestamptz, ends_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s      public.coach_booking_settings;
  v_len  interval;
  v_gap  interval;
  v_day  date;
  h      record;
  t      timestamptz;
  v_stop timestamptz;
  v_next timestamptz;
BEGIN
  SELECT * INTO s FROM public.coach_booking_settings WHERE coach_id = p_coach AND open;
  IF NOT FOUND THEN RETURN; END IF;
  v_len := make_interval(mins => coalesce(p_minutes, s.duration_min));
  v_gap := make_interval(mins => s.buffer_min);
  FOR i IN 0..s.horizon_days LOOP
    v_day := (p_now AT TIME ZONE s.timezone)::date + i;
    FOR h IN
      SELECT x.start_t, x.end_t FROM jsonb_to_recordset(s.hours) AS j(dow int, start text, "end" text)
        CROSS JOIN LATERAL (SELECT j.start::time AS start_t, j."end"::time AS end_t) x
       WHERE j.dow = extract(isodow FROM v_day)::int - 1
       ORDER BY 1
    LOOP
      t := (v_day + h.start_t) AT TIME ZONE s.timezone;
      v_stop := (v_day + h.end_t) AT TIME ZONE s.timezone;
      WHILE t + v_len <= v_stop LOOP
        SELECT max(b.busy_to) INTO v_next
          FROM public._coach_busy(p_coach, t - v_gap, t + v_len + v_gap, p_exclude) b;
        IF v_next IS NOT NULL THEN
          -- Arrondi aux cinq minutes du dessus : jamais « 10 h 07 ».
          t := greatest(date_bin('5 minutes', v_next + v_gap + interval '4 minutes 59 seconds', timestamptz '2000-01-01 00:00+00'), t + interval '5 minutes');
        ELSE
          IF t >= p_now + make_interval(mins => s.min_notice_min) THEN
            starts_at := t; ends_at := t + v_len; RETURN NEXT;
          END IF;
          t := t + v_len + v_gap;
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public._appointment_log(a public.appointments, p_action text, p_old timestamptz, p_notify uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.appointment_history (appointment_id, athlete_id, actor_id, action, old_starts_at, starts_at, notify_id)
  VALUES (a.id, a.athlete_id, auth.uid(), p_action, p_old, a.starts_at, p_notify);
$$;

/* Verrou par coach : deux réponses au même instant passent l'une après l'autre. */
CREATE OR REPLACE FUNCTION public._appointment_lock(p_coach uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT pg_advisory_xact_lock(hashtextextended('rdv:' || p_coach, 0));
$$;

/* Le rendez-vous, verrouillé, si l'appelant y a droit. p_as : 'athlete', 'coach' ou NULL (l'un des deux). */
CREATE OR REPLACE FUNCTION public._appointment_for(p_id uuid, p_as text)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.appointments;
BEGIN
  SELECT * INTO a FROM public.appointments WHERE id = p_id;
  IF a.id IS NULL OR auth.uid() IS NULL OR NOT (
       (p_as IS DISTINCT FROM 'coach' AND a.athlete_id = auth.uid())
    OR (p_as IS DISTINCT FROM 'athlete' AND public.is_coach_of(a.athlete_id))) THEN
    RAISE EXCEPTION 'Rendez-vous introuvable' USING ERRCODE = '42501';
  END IF;
  PERFORM public._appointment_lock(a.coach_id);
  SELECT * INTO a FROM public.appointments WHERE id = p_id FOR UPDATE;
  RETURN a;
END;
$$;

CREATE OR REPLACE FUNCTION public._valid_timezone(p text)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = public AS $$
BEGIN
  PERFORM now() AT TIME ZONE p;
  RETURN coalesce(nullif(p, ''), 'Europe/Paris');
EXCEPTION WHEN invalid_parameter_value THEN
  RETURN 'Europe/Paris';
END;
$$;

/* Prochaines dates des séries, proposées lead_days avant. Heure locale : juste au changement d'heure. */
CREATE OR REPLACE FUNCTION public._appointment_series_fill(p_now timestamptz, p_series uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s     public.appointment_series;
  a     public.appointments;
  v_day date;
  v_at  timestamptz;
  n     integer := 0;
BEGIN
  FOR s IN SELECT * FROM public.appointment_series WHERE active AND (p_series IS NULL OR id = p_series) LOOP
    IF NOT public._coach_follows(s.coach_id, s.athlete_id) THEN
      UPDATE public.appointment_series SET active = false WHERE id = s.id;
      CONTINUE;
    END IF;
    SELECT max(series_day) + 7 * s.interval_weeks INTO v_day FROM public.appointments WHERE series_id = s.id;
    v_day := coalesce(v_day, s.first_day);
    LOOP
      v_at := (v_day + s.local_time) AT TIME ZONE s.timezone;
      EXIT WHEN v_at > p_now + make_interval(days => s.lead_days);
      IF v_at > p_now THEN
        INSERT INTO public.appointments (coach_id, athlete_id, series_id, series_day, title, starts_at, ends_at, timezone, status, video_mode, video_url, note, proposed_at)
        VALUES (s.coach_id, s.athlete_id, s.id, v_day, s.title, v_at, v_at + make_interval(mins => s.duration_min), s.timezone, 'propose', s.video_mode, s.video_url, s.note, p_now)
        ON CONFLICT ON CONSTRAINT appointments_series_day_key DO NOTHING
        RETURNING * INTO a;
        IF a.id IS NOT NULL THEN
          INSERT INTO public.appointment_history (appointment_id, athlete_id, action, starts_at, notify_id)
          VALUES (a.id, a.athlete_id, 'propose', a.starts_at, a.athlete_id);
          n := n + 1;
        END IF;
        a := NULL;
      END IF;
      v_day := v_day + 7 * s.interval_weeks;
    END LOOP;
  END LOOP;
  RETURN n;
END;
$$;

-- ─────────────────────────── RPC de l'athlète ───────────────────────────

/* Le coach a-t-il ouvert ses créneaux ? (sinon : lien Calendly, ou rien) */
CREATE OR REPLACE FUNCTION public.appointment_booking_open(p_coach uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public._coach_follows(p_coach, auth.uid())
     AND EXISTS (SELECT 1 FROM public.coach_booking_settings s
                  WHERE s.coach_id = p_coach AND s.open AND jsonb_array_length(s.hours) > 0);
$$;

/* Heures libres : pour déplacer p_appointment, ou pour réserver avec p_coach. */
CREATE OR REPLACE FUNCTION public.appointment_slots(p_coach uuid DEFAULT NULL, p_appointment uuid DEFAULT NULL)
RETURNS TABLE (starts_at timestamptz, ends_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.appointments;
BEGIN
  IF p_appointment IS NOT NULL THEN
    SELECT * INTO a FROM public.appointments x WHERE x.id = p_appointment AND x.athlete_id = auth.uid();
    IF a.id IS NULL THEN RAISE EXCEPTION 'Rendez-vous introuvable' USING ERRCODE = '42501'; END IF;
    RETURN QUERY SELECT f.starts_at, f.ends_at
      FROM public._free_slots(a.coach_id, (extract(epoch FROM a.ends_at - a.starts_at) / 60)::int, a.id, now()) f
     WHERE f.starts_at <> a.starts_at ORDER BY 1;
  ELSE
    IF NOT public._coach_follows(p_coach, auth.uid()) THEN
      RAISE EXCEPTION 'Ce n''est pas ton coach' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY SELECT f.starts_at, f.ends_at FROM public._free_slots(p_coach, NULL, NULL, now()) f ORDER BY 1;
  END IF;
END;
$$;

/* « Je serai là ». Rejouable. */
CREATE OR REPLACE FUNCTION public.appointment_accept(p_id uuid)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.appointments;
BEGIN
  a := public._appointment_for(p_id, 'athlete');
  IF a.status = 'confirme' THEN RETURN a; END IF;
  IF a.status NOT IN ('propose', 'refuse') OR a.starts_at <= now() THEN
    RAISE EXCEPTION 'Ce rendez-vous n''est plus d''actualité' USING ERRCODE = 'RDV02';
  END IF;
  -- Refusé entre-temps : la plage a pu être proposée à quelqu'un d'autre.
  IF a.status = 'refuse' AND EXISTS (SELECT 1 FROM public._coach_busy(a.coach_id, a.starts_at, a.ends_at, a.id)) THEN
    RAISE EXCEPTION 'Ce créneau n''est plus libre' USING ERRCODE = 'RDV01';
  END IF;
  UPDATE public.appointments SET status = 'confirme', responded_at = now(), reply_note = NULL, reminded_at = NULL, updated_at = now()
   WHERE id = a.id RETURNING * INTO a;
  PERFORM public._appointment_log(a, 'accepte', NULL, a.coach_id);
  RETURN a;
EXCEPTION WHEN exclusion_violation THEN
  RAISE EXCEPTION 'Ce créneau n''est plus libre' USING ERRCODE = 'RDV01';
END;
$$;

/* « Je ne peux pas », sans autre créneau : à recaler par le coach. */
CREATE OR REPLACE FUNCTION public.appointment_decline(p_id uuid, p_note text DEFAULT NULL)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.appointments;
BEGIN
  a := public._appointment_for(p_id, 'athlete');
  IF a.status NOT IN ('propose', 'confirme', 'refuse') THEN
    RAISE EXCEPTION 'Ce rendez-vous n''est plus d''actualité' USING ERRCODE = 'RDV02';
  END IF;
  UPDATE public.appointments SET status = 'refuse', responded_at = now(), reply_note = nullif(btrim(left(p_note, 500)), ''), updated_at = now()
   WHERE id = a.id RETURNING * INTO a;
  PERFORM public._appointment_log(a, 'refuse', NULL, a.coach_id);
  RETURN a;
END;
$$;

/* Un autre créneau, pris dans les heures libres : confirmé aussitôt. */
CREATE OR REPLACE FUNCTION public.appointment_pick(p_id uuid, p_starts_at timestamptz)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a      public.appointments;
  v_old  timestamptz;
  v_was  text;
  v_mins int;
BEGIN
  a := public._appointment_for(p_id, 'athlete');
  IF a.status = 'confirme' AND a.starts_at = p_starts_at THEN RETURN a; END IF;
  IF a.status NOT IN ('propose', 'confirme', 'refuse') THEN
    RAISE EXCEPTION 'Ce rendez-vous n''est plus d''actualité' USING ERRCODE = 'RDV02';
  END IF;
  v_old := a.starts_at; v_was := a.status;
  v_mins := (extract(epoch FROM a.ends_at - a.starts_at) / 60)::int;
  IF NOT EXISTS (SELECT 1 FROM public._free_slots(a.coach_id, v_mins, a.id, now()) f WHERE f.starts_at = p_starts_at) THEN
    RAISE EXCEPTION 'Ce créneau n''est plus libre' USING ERRCODE = 'RDV01';
  END IF;
  UPDATE public.appointments
     SET starts_at = p_starts_at, ends_at = p_starts_at + make_interval(mins => v_mins), status = 'confirme',
         responded_at = now(), reply_note = NULL, reminded_at = NULL, updated_at = now()
   WHERE id = a.id RETURNING * INTO a;
  PERFORM public._appointment_log(a, CASE WHEN v_was = 'confirme' THEN 'deplace' ELSE 'choisit' END, v_old, a.coach_id);
  RETURN a;
EXCEPTION WHEN exclusion_violation THEN
  RAISE EXCEPTION 'Ce créneau n''est plus libre' USING ERRCODE = 'RDV01';
END;
$$;

/* Rendez-vous demandé par l'athlète depuis le « + » d'un jour : confirmé aussitôt. */
CREATE OR REPLACE FUNCTION public.appointment_book(p_coach uuid, p_starts_at timestamptz)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a public.appointments;
  s public.coach_booking_settings;
BEGIN
  IF NOT coalesce(public._coach_follows(p_coach, auth.uid()), false) THEN
    RAISE EXCEPTION 'Ce n''est pas ton coach' USING ERRCODE = '42501';
  END IF;
  PERFORM public._appointment_lock(p_coach);
  IF (SELECT count(*) FROM public.appointments x
       WHERE x.athlete_id = auth.uid() AND x.coach_id = p_coach AND x.status IN ('propose', 'confirme') AND x.starts_at > now()) >= 5 THEN
    RAISE EXCEPTION 'Tu as déjà cinq rendez-vous à venir' USING ERRCODE = 'RDV03';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public._free_slots(p_coach, NULL, NULL, now()) f WHERE f.starts_at = p_starts_at) THEN
    RAISE EXCEPTION 'Ce créneau n''est plus libre' USING ERRCODE = 'RDV01';
  END IF;
  SELECT * INTO s FROM public.coach_booking_settings WHERE coach_id = p_coach;
  INSERT INTO public.appointments (coach_id, athlete_id, title, starts_at, ends_at, timezone, status, video_mode, video_url, responded_at)
  VALUES (p_coach, auth.uid(), 'Point hebdo', p_starts_at, p_starts_at + make_interval(mins => s.duration_min), s.timezone, 'confirme', s.video_mode, s.video_url, now())
  RETURNING * INTO a;
  PERFORM public._appointment_log(a, 'reserve', NULL, a.coach_id);
  RETURN a;
EXCEPTION WHEN exclusion_violation THEN
  RAISE EXCEPTION 'Ce créneau n''est plus libre' USING ERRCODE = 'RDV01';
END;
$$;

-- ─────────────────────────── RPC du coach ───────────────────────────

/* Ce que le coach a déjà sur ce créneau : un avertissement, jamais un refus. */
CREATE OR REPLACE FUNCTION public.appointment_conflicts(p_starts_at timestamptz, p_minutes integer, p_exclude uuid DEFAULT NULL)
RETURNS TABLE (starts_at timestamptz, ends_at timestamptz, status text, who text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT b.busy_from, b.busy_to, b.status,
         (SELECT coalesce(nullif(btrim(p.first_name), ''), nullif(split_part(btrim(p.full_name), ' ', 1), '')) FROM public.profiles p WHERE p.id = b.athlete_id)
    FROM public._coach_busy(auth.uid(), p_starts_at, p_starts_at + make_interval(mins => p_minutes), p_exclude) b
   ORDER BY 1;
$$;

CREATE OR REPLACE FUNCTION public.appointment_propose(
  p_athlete uuid, p_starts_at timestamptz, p_minutes integer, p_title text, p_timezone text,
  p_video_mode text, p_video_url text DEFAULT NULL, p_note text DEFAULT NULL, p_weekly boolean DEFAULT false)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a    public.appointments;
  v_tz text := public._valid_timezone(p_timezone);
  v_s  uuid;
BEGIN
  IF auth.uid() IS NULL OR p_athlete = auth.uid() OR NOT public.is_coach_of(p_athlete) THEN
    RAISE EXCEPTION 'Ce n''est pas ton athlète' USING ERRCODE = '42501';
  END IF;
  IF p_starts_at <= now() THEN
    RAISE EXCEPTION 'Cette heure est déjà passée' USING ERRCODE = 'RDV04';
  END IF;
  PERFORM public._appointment_lock(auth.uid());
  IF p_weekly THEN
    INSERT INTO public.appointment_series (coach_id, athlete_id, title, first_day, local_time, timezone, duration_min, video_mode, video_url, note)
    VALUES (auth.uid(), p_athlete, btrim(p_title), (p_starts_at AT TIME ZONE v_tz)::date, (p_starts_at AT TIME ZONE v_tz)::time, v_tz,
            p_minutes, p_video_mode, nullif(btrim(p_video_url), ''), nullif(btrim(p_note), ''))
    RETURNING id INTO v_s;
  END IF;
  INSERT INTO public.appointments (coach_id, athlete_id, series_id, series_day, title, starts_at, ends_at, timezone, status, video_mode, video_url, note)
  VALUES (auth.uid(), p_athlete, v_s, CASE WHEN p_weekly THEN (p_starts_at AT TIME ZONE v_tz)::date END, btrim(p_title), p_starts_at,
          p_starts_at + make_interval(mins => p_minutes), v_tz, 'propose', p_video_mode, nullif(btrim(p_video_url), ''), nullif(btrim(p_note), ''))
  RETURNING * INTO a;
  PERFORM public._appointment_log(a, 'propose', NULL, a.athlete_id);
  IF v_s IS NOT NULL THEN PERFORM public._appointment_series_fill(now(), v_s); END IF;
  RETURN a;
END;
$$;

/* Le coach corrige. Nouvelle heure ou nouvelle durée : l'athlète doit de nouveau répondre. */
CREATE OR REPLACE FUNCTION public.appointment_update(
  p_id uuid, p_starts_at timestamptz, p_minutes integer, p_title text,
  p_video_mode text, p_video_url text DEFAULT NULL, p_note text DEFAULT NULL)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a       public.appointments;
  v_old   timestamptz;
  v_moved boolean;
BEGIN
  a := public._appointment_for(p_id, 'coach');
  IF a.status NOT IN ('propose', 'confirme', 'refuse') THEN
    RAISE EXCEPTION 'Ce rendez-vous n''est plus d''actualité' USING ERRCODE = 'RDV02';
  END IF;
  v_old := a.starts_at;
  v_moved := a.starts_at <> p_starts_at OR a.ends_at - a.starts_at <> make_interval(mins => p_minutes);
  IF v_moved AND p_starts_at <= now() THEN
    RAISE EXCEPTION 'Cette heure est déjà passée' USING ERRCODE = 'RDV04';
  END IF;
  UPDATE public.appointments
     SET starts_at = p_starts_at, ends_at = p_starts_at + make_interval(mins => p_minutes), title = btrim(p_title),
         video_mode = p_video_mode, video_url = nullif(btrim(p_video_url), ''), note = nullif(btrim(p_note), ''),
         status          = CASE WHEN v_moved THEN 'propose' ELSE status END,
         proposed_at     = CASE WHEN v_moved THEN now() ELSE proposed_at END,
         responded_at    = CASE WHEN v_moved THEN NULL ELSE responded_at END,
         reply_note      = CASE WHEN v_moved THEN NULL ELSE reply_note END,
         nudged_at       = CASE WHEN v_moved THEN NULL ELSE nudged_at END,
         coach_warned_at = CASE WHEN v_moved THEN NULL ELSE coach_warned_at END,
         reminded_at     = CASE WHEN v_moved THEN NULL ELSE reminded_at END,
         updated_at = now()
   WHERE id = a.id RETURNING * INTO a;
  IF v_moved THEN PERFORM public._appointment_log(a, 'deplace', v_old, a.athlete_id); END IF;
  RETURN a;
END;
$$;

/* Arrête la répétition. Les rendez-vous déjà proposés restent. */
CREATE OR REPLACE FUNCTION public.appointment_series_stop(p_series uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.appointment_series SET active = false WHERE id = p_series AND public.is_coach_of(athlete_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Répétition introuvable' USING ERRCODE = '42501'; END IF;
END;
$$;

/* Annulé par l'un ou l'autre : la plage redevient libre, l'autre est prévenu. */
CREATE OR REPLACE FUNCTION public.appointment_cancel(p_id uuid)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a     public.appointments;
  v_was text;
BEGIN
  a := public._appointment_for(p_id, NULL);
  IF a.status = 'annule' THEN RETURN a; END IF;
  IF a.status = 'passe' THEN
    RAISE EXCEPTION 'Ce rendez-vous n''est plus d''actualité' USING ERRCODE = 'RDV02';
  END IF;
  v_was := a.status;
  UPDATE public.appointments SET status = 'annule', updated_at = now() WHERE id = a.id RETURNING * INTO a;
  PERFORM public._appointment_log(a, 'annule', NULL,
    CASE WHEN auth.uid() = a.athlete_id THEN a.coach_id WHEN v_was = 'refuse' THEN NULL ELSE a.athlete_id END);
  RETURN a;
END;
$$;

-- ─────────────────────────── Fin du suivi ───────────────────────────

/* Le coach ne suit plus l'athlète : leurs rendez-vous à venir tombent, sans message. */
CREATE OR REPLACE FUNCTION public.tg_appointments_unfollow()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_athlete uuid;
  v_coach   uuid;
BEGIN
  IF TG_TABLE_NAME = 'profiles' THEN
    v_athlete := OLD.id; v_coach := OLD.coach_id;
  ELSE
    v_athlete := OLD.athlete_id; v_coach := OLD.co_coach_id;
  END IF;
  IF v_coach IS NULL OR public._coach_follows(v_coach, v_athlete) THEN RETURN NULL; END IF;
  UPDATE public.appointment_series SET active = false WHERE athlete_id = v_athlete AND coach_id = v_coach AND active;
  WITH gone AS (
    UPDATE public.appointments SET status = 'annule', updated_at = now()
     WHERE athlete_id = v_athlete AND coach_id = v_coach AND status IN ('propose', 'confirme', 'refuse') AND ends_at > now()
     RETURNING id, athlete_id, starts_at)
  INSERT INTO public.appointment_history (appointment_id, athlete_id, action, starts_at)
  SELECT id, athlete_id, 'annule', starts_at FROM gone;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'tg_appointments_unfollow : %', SQLERRM;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS appointments_unfollow ON public.profiles;
CREATE TRIGGER appointments_unfollow AFTER UPDATE OF coach_id ON public.profiles
  FOR EACH ROW WHEN (OLD.coach_id IS DISTINCT FROM NEW.coach_id)
  EXECUTE FUNCTION public.tg_appointments_unfollow();
DROP TRIGGER IF EXISTS appointments_unfollow ON public.athlete_co_coaches;
CREATE TRIGGER appointments_unfollow AFTER DELETE ON public.athlete_co_coaches
  FOR EACH ROW EXECUTE FUNCTION public.tg_appointments_unfollow();

-- ─────────────────────────── Passage horaire ───────────────────────────

/* Rendez-vous terminés, puis prochaines dates des séries. */
CREATE OR REPLACE FUNCTION public.appointments_tick(p_now timestamptz DEFAULT now())
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  WITH done AS (
    UPDATE public.appointments SET status = 'passe', updated_at = now()
     WHERE status IN ('propose', 'confirme') AND ends_at < p_now
     RETURNING id, athlete_id, starts_at)
  INSERT INTO public.appointment_history (appointment_id, athlete_id, action, starts_at)
  SELECT id, athlete_id, 'passe', starts_at FROM done;
  PERFORM public._appointment_series_fill(p_now);
END;
$$;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'appointments-tick') THEN
    PERFORM cron.unschedule('appointments-tick');
  END IF;
  PERFORM cron.schedule('appointments-tick', '12 * * * *', 'SELECT public.appointments_tick()');
EXCEPTION WHEN undefined_table OR invalid_schema_name OR undefined_function THEN
  RAISE WARNING 'pg_cron absent : appointments-tick non planifié.';
END;
$do$;

-- ─────────────────────────── Notifications ───────────────────────────

/*
  Messages de rendez-vous dus à p_now (service_role seulement), 7 h - 21 h à Paris.
  Hors du plafond de 3 par jour : quelqu'un attend une réponse.
    athlète : proposition ou nouvelle heure ; relance unique après 24 h ; annulation ; rappel 1 h avant
    coach   : réponse, créneau choisi ou déplacé, annulation ; toujours sans réponse 48 h avant
  Un seul message par rendez-vous et par passage : le dernier fait. log_id = le
  rendez-vous (notification_report n'y trouve pas de ligne de journal, c'est voulu).
*/
CREATE OR REPLACE FUNCTION public.notification_claim_due_appointments(p_now timestamptz DEFAULT now())
RETURNS TABLE (log_id uuid, user_id uuid, slot text, kind text, parts jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_hour int := extract(hour FROM p_now AT TIME ZONE 'Europe/Paris')::int;
BEGIN
  UPDATE public.appointment_history h SET notified_at = p_now
   WHERE h.notified_at IS NULL AND h.notify_id IS NOT NULL
     AND (h.created_at < p_now - interval '36 hours'
          OR EXISTS (SELECT 1 FROM public.notification_settings s WHERE s.user_id = h.notify_id AND NOT s.appointments));

  IF v_hour < 7 OR v_hour >= 21 THEN RETURN; END IF;

  RETURN QUERY
  WITH reach AS (
    SELECT DISTINCT ps.user_id AS id FROM public.push_subscriptions ps
     WHERE NOT EXISTS (SELECT 1 FROM public.notification_settings s WHERE s.user_id = ps.user_id AND NOT s.appointments)
  ), taken AS (
    UPDATE public.appointment_history h SET notified_at = p_now
     WHERE h.notified_at IS NULL AND h.notify_id IN (SELECT id FROM reach)
     RETURNING h.appointment_id, h.notify_id, h.action, h.created_at
  ), facts AS (
    SELECT DISTINCT ON (t.appointment_id, t.notify_id) t.appointment_id AS id, t.notify_id AS who, t.action AS what
      FROM taken t ORDER BY t.appointment_id, t.notify_id, t.created_at DESC
  ), nudged AS (
    UPDATE public.appointments a SET nudged_at = p_now
     WHERE a.status = 'propose' AND a.nudged_at IS NULL AND a.proposed_at <= p_now - interval '24 hours'
       AND a.starts_at > p_now + interval '1 hour' AND a.athlete_id IN (SELECT id FROM reach)
     RETURNING a.id, a.athlete_id AS who, 'relance'::text AS what
  ), reminded AS (
    UPDATE public.appointments a SET reminded_at = p_now
     WHERE a.status = 'confirme' AND a.reminded_at IS NULL
       AND a.starts_at > p_now AND a.starts_at <= p_now + interval '1 hour'
       AND a.athlete_id IN (SELECT id FROM reach)
     RETURNING a.id, a.athlete_id AS who, 'rappel'::text AS what
  ), warned AS (
    UPDATE public.appointments a SET coach_warned_at = p_now
     WHERE a.status = 'propose' AND a.coach_warned_at IS NULL AND a.proposed_at <= p_now - interval '12 hours'
       AND a.starts_at > p_now AND a.starts_at <= p_now + interval '48 hours'
       AND a.coach_id IN (SELECT id FROM reach)
     RETURNING a.id, a.coach_id AS who, 'sans_reponse'::text AS what
  ), due AS (
    SELECT * FROM facts UNION ALL SELECT * FROM reminded UNION ALL SELECT * FROM warned
    UNION ALL
    -- La relance s'efface devant une annonce du même passage.
    SELECT n.* FROM nudged n WHERE NOT EXISTS (SELECT 1 FROM facts f WHERE f.id = n.id AND f.who = n.who)
  )
  SELECT a.id, d.who, 'rdv:' || a.id || ':' || d.what, 'rdv'::text,
         jsonb_build_object(
           'for', CASE WHEN d.who = a.athlete_id THEN 'athlete' ELSE 'coach' END,
           'what', d.what, 'appointment', a.id, 'athlete', a.athlete_id,
           'name', (SELECT coalesce(nullif(btrim(p.first_name), ''), nullif(split_part(btrim(p.full_name), ' ', 1), ''))
                      FROM public.profiles p WHERE p.id = CASE WHEN d.who = a.athlete_id THEN a.coach_id ELSE a.athlete_id END),
           'starts_at', a.starts_at, 'timezone', a.timezone,
           'minutes', (extract(epoch FROM a.ends_at - a.starts_at) / 60)::int,
           'day', (a.starts_at AT TIME ZONE a.timezone)::date,
           'phone', a.video_mode = 'telephone')
    FROM due d JOIN public.appointments a ON a.id = d.id
   -- L'athlète a déjà répondu, ou l'heure est passée : plus rien à demander.
   WHERE NOT (d.what IN ('propose', 'deplace') AND d.who = a.athlete_id AND (a.status <> 'propose' OR a.starts_at <= p_now))
     AND NOT (d.what = 'annule' AND a.starts_at <= p_now);
END;
$$;

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    '_coach_follows(uuid, uuid)', '_coach_busy(uuid, timestamptz, timestamptz, uuid)', '_free_slots(uuid, integer, uuid, timestamptz)',
    '_appointment_log(public.appointments, text, timestamptz, uuid)', '_appointment_lock(uuid)', '_appointment_for(uuid, text)',
    '_valid_timezone(text)', '_appointment_series_fill(timestamptz, uuid)', 'tg_appointments_unfollow()',
    'appointments_tick(timestamptz)', 'notification_claim_due_appointments(timestamptz)']
  LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon, authenticated';
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'appointment_booking_open(uuid)', 'appointment_slots(uuid, uuid)', 'appointment_accept(uuid)', 'appointment_decline(uuid, text)',
    'appointment_pick(uuid, timestamptz)', 'appointment_book(uuid, timestamptz)', 'appointment_conflicts(timestamptz, integer, uuid)',
    'appointment_propose(uuid, timestamptz, integer, text, text, text, text, text, boolean)',
    'appointment_update(uuid, timestamptz, integer, text, text, text, text)', 'appointment_series_stop(uuid)', 'appointment_cancel(uuid)']
  LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO authenticated';
  END LOOP;
END;
$do$;
REVOKE ALL ON FUNCTION public._valid_booking_hours(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._valid_booking_hours(jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.appointments_tick(timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.notification_claim_due_appointments(timestamptz) TO service_role;
