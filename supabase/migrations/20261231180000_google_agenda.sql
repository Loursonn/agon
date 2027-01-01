-- Rendez-vous, lot 2 : agenda extérieur du coach (Google), facultatif.
-- Conception : docs/RENDEZ_VOUS.md. Dépend de 20261231120000_appointments.sql.
--
-- Agon reste la référence. Chaque rendez-vous d'un coach connecté a une ligne
-- appointment_calendar : ce qui reste à écrire (rev > done_rev) et la dernière
-- heure connue des deux côtés (synced_*). C'est elle qui dit QUI a bougé.

-- ─────────────────────────────── Tables ───────────────────────────────

CREATE TABLE IF NOT EXISTS public.calendar_connections (
  coach_id        uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider        text NOT NULL DEFAULT 'google',
  status          text NOT NULL DEFAULT 'active',
  calendar_id     text,
  calendar_name   text,
  connected_at    timestamptz NOT NULL DEFAULT now(),
  last_pull_at    timestamptz,
  last_attempt_at timestamptz,
  last_error      text,
  locked_until    timestamptz,
  lock_token      uuid,
  CONSTRAINT calendar_connections_provider_check CHECK (provider IN ('google')),
  CONSTRAINT calendar_connections_status_check CHECK (status IN ('active', 'reconnect'))
);
COMMENT ON TABLE public.calendar_connections IS 'Agenda extérieur d''un coach. Aucun jeton ici : voir calendar_tokens. status reconnect = accès retiré ou expiré.';

CREATE TABLE IF NOT EXISTS public.calendar_tokens (
  coach_id          uuid PRIMARY KEY REFERENCES public.calendar_connections(coach_id) ON DELETE CASCADE,
  access_secret_id  uuid NOT NULL,
  refresh_secret_id uuid NOT NULL,
  access_expires_at timestamptz,
  updated_at        timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.calendar_tokens IS 'Références Vault. RLS sans aucune politique : service_role seulement.';

CREATE TABLE IF NOT EXISTS public.calendar_oauth_states (
  state         text PRIMARY KEY,
  coach_id      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code_verifier text NOT NULL,
  redirect_uri  text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS calendar_oauth_states_coach_idx ON public.calendar_oauth_states (coach_id);

-- Heures prises dans l'agenda du coach. Jamais de titre ni de détail.
CREATE TABLE IF NOT EXISTS public.calendar_busy (
  coach_id  uuid NOT NULL REFERENCES public.calendar_connections(coach_id) ON DELETE CASCADE,
  event_id  text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at   timestamptz NOT NULL,
  PRIMARY KEY (coach_id, event_id),
  CONSTRAINT calendar_busy_range_check CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS calendar_busy_range_idx ON public.calendar_busy (coach_id, starts_at);
COMMENT ON TABLE public.calendar_busy IS 'Heures prises dans l''agenda extérieur (sans titre). Lu par _coach_busy seulement.';

CREATE TABLE IF NOT EXISTS public.appointment_calendar (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  appointment_id uuid UNIQUE REFERENCES public.appointments(id) ON DELETE SET NULL,
  calendar_id    text NOT NULL,
  event_id       text,
  adopted        boolean NOT NULL DEFAULT false,
  rev            bigint NOT NULL DEFAULT 1,
  done_rev       bigint NOT NULL DEFAULT 0,
  synced_from    timestamptz,
  synced_to      timestamptz,
  attempts       smallint NOT NULL DEFAULT 0,
  next_try_at    timestamptz NOT NULL DEFAULT now(),
  last_error     text,
  CONSTRAINT appointment_calendar_event_key UNIQUE (coach_id, event_id)
);
CREATE INDEX IF NOT EXISTS appointment_calendar_pending_idx ON public.appointment_calendar (coach_id, next_try_at) WHERE rev > done_rev;
COMMENT ON TABLE public.appointment_calendar IS 'Rendez-vous <-> événement d''agenda. rev > done_rev : à écrire. appointment_id nul : événement à effacer. adopted : événement créé par le coach, repris par Agon.';

ALTER TABLE public.appointment_series ADD COLUMN IF NOT EXISTS calendar_event_id text;
COMMENT ON COLUMN public.appointment_series.calendar_event_id IS 'Série existante de l''agenda du coach, reprise sans la modifier : chaque semaine s''écrit sur sa propre date.';
CREATE UNIQUE INDEX IF NOT EXISTS appointment_series_calendar_key ON public.appointment_series (coach_id, calendar_event_id) WHERE active AND calendar_event_id IS NOT NULL;

ALTER TABLE public.calendar_connections  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_tokens       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_busy         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_calendar  ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calendar_connections, public.calendar_tokens, public.calendar_oauth_states, public.calendar_busy, public.appointment_calendar FROM anon, authenticated;
GRANT ALL ON public.calendar_connections, public.calendar_tokens, public.calendar_oauth_states, public.calendar_busy, public.appointment_calendar TO service_role;

-- Le coach lit sa connexion et ses heures prises (export de ses données). Jamais ses athlètes.
DROP POLICY IF EXISTS calendar_connections_own ON public.calendar_connections;
CREATE POLICY calendar_connections_own ON public.calendar_connections FOR SELECT TO authenticated USING (coach_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS calendar_busy_own ON public.calendar_busy;
CREATE POLICY calendar_busy_own ON public.calendar_busy FOR SELECT TO authenticated USING (coach_id = (SELECT auth.uid()));
GRANT SELECT (coach_id, provider, status, calendar_id, calendar_name, connected_at, last_pull_at) ON public.calendar_connections TO authenticated;
GRANT SELECT ON public.calendar_busy TO authenticated;

DROP TRIGGER IF EXISTS calendar_tokens_drop_secrets ON public.calendar_tokens;
CREATE TRIGGER calendar_tokens_drop_secrets AFTER DELETE ON public.calendar_tokens
  FOR EACH ROW EXECUTE FUNCTION public.provider_tokens_drop_secrets();

-- ───────────────────── Heures prises, créneaux libres ─────────────────────

CREATE OR REPLACE FUNCTION public._coach_busy(p_coach uuid, p_from timestamptz, p_to timestamptz, p_exclude uuid DEFAULT NULL)
RETURNS TABLE (busy_from timestamptz, busy_to timestamptz, status text, athlete_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.starts_at, a.ends_at, a.status, a.athlete_id
    FROM public.appointments a
   WHERE a.coach_id = p_coach AND a.status IN ('propose', 'confirme')
     AND a.starts_at < p_to AND a.ends_at > p_from
     AND a.id IS DISTINCT FROM p_exclude
  UNION ALL
  -- Un événement relié à un rendez-vous est déjà compté ci-dessus (ou ne compte plus).
  SELECT b.starts_at, b.ends_at, 'agenda', NULL::uuid
    FROM public.calendar_busy b
   WHERE b.coach_id = p_coach AND b.starts_at < p_to AND b.ends_at > p_from
     AND NOT EXISTS (SELECT 1 FROM public.appointment_calendar l WHERE l.coach_id = b.coach_id AND l.event_id = b.event_id);
$$;

/* Agenda choisi mais pas relu depuis 12 h : ses heures prises ne sont plus sûres. */
CREATE OR REPLACE FUNCTION public._calendar_blind(p_coach uuid, p_now timestamptz)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.calendar_connections c
                  WHERE c.coach_id = p_coach AND c.calendar_id IS NOT NULL
                    AND coalesce(c.last_pull_at, '-infinity') < p_now - interval '12 hours');
$$;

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
  -- Mieux vaut aucun créneau qu'une heure déjà prise.
  IF public._calendar_blind(p_coach, p_now) THEN RETURN; END IF;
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

-- ─────────────────────── À écrire dans l'agenda ───────────────────────

/* Identifiant choisi par Agon : une création rejouée ne fait jamais de doublon (base32hex : a-v, 0-9). */
CREATE OR REPLACE FUNCTION public._calendar_event_id(p_appointment uuid)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT 'agon' || replace(p_appointment::text, '-', '');
$$;

CREATE OR REPLACE FUNCTION public._calendar_mark(a public.appointments)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.appointment_calendar AS l (coach_id, appointment_id, calendar_id, event_id, adopted)
  SELECT a.coach_id, a.id, c.calendar_id,
         CASE WHEN s.calendar_event_id IS NULL THEN public._calendar_event_id(a.id) END, s.calendar_event_id IS NOT NULL
    FROM public.calendar_connections c
    LEFT JOIN public.appointment_series s ON s.id = a.series_id
   WHERE c.coach_id = a.coach_id AND c.calendar_id IS NOT NULL
  ON CONFLICT (appointment_id) DO UPDATE SET rev = l.rev + 1, attempts = 0, next_try_at = now();
$$;

/* Une panne ici ne doit jamais faire échouer la réponse de l'athlète. */
CREATE OR REPLACE FUNCTION public.tg_appointment_calendar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.appointment_calendar SET appointment_id = NULL, rev = rev + 1, attempts = 0, next_try_at = now()
     WHERE appointment_id = OLD.id;
    RETURN OLD;
  END IF;
  IF NEW.status <> 'passe' AND NEW.ends_at > now() THEN PERFORM public._calendar_mark(NEW); END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'tg_appointment_calendar : %', SQLERRM;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS appointment_calendar_new ON public.appointments;
CREATE TRIGGER appointment_calendar_new AFTER INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.tg_appointment_calendar();
DROP TRIGGER IF EXISTS appointment_calendar_change ON public.appointments;
CREATE TRIGGER appointment_calendar_change AFTER UPDATE ON public.appointments
  FOR EACH ROW WHEN (
    OLD.status IS DISTINCT FROM NEW.status OR OLD.starts_at <> NEW.starts_at OR OLD.ends_at <> NEW.ends_at
    OR OLD.title <> NEW.title OR OLD.video_mode <> NEW.video_mode
    -- Le lien Meet vient de l'agenda : le recopier dans Agon ne redemande rien, le perdre si.
    OR (OLD.video_url IS DISTINCT FROM NEW.video_url AND (NEW.video_mode <> 'meet' OR NEW.video_url IS NULL)))
  EXECUTE FUNCTION public.tg_appointment_calendar();
DROP TRIGGER IF EXISTS appointment_calendar_gone ON public.appointments;
CREATE TRIGGER appointment_calendar_gone BEFORE DELETE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.tg_appointment_calendar();

-- ─────────────────────── Connexion (service_role) ───────────────────────

CREATE OR REPLACE FUNCTION public.calendar_state_consume(p_state text, p_coach uuid)
RETURNS TABLE (code_verifier text, redirect_uri text)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.calendar_oauth_states s
   WHERE s.state = p_state AND s.coach_id = p_coach AND s.created_at > now() - interval '10 minutes'
  RETURNING s.code_verifier, s.redirect_uri;
$$;

/* Enregistre la connexion et ses jetons (Vault). Sans nouveau jeton de rafraîchissement, l'ancien reste. */
CREATE OR REPLACE FUNCTION public.calendar_token_write(p_coach uuid, p_access text, p_refresh text, p_expires_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, vault AS $$
DECLARE t public.calendar_tokens;
BEGIN
  INSERT INTO public.calendar_connections (coach_id) VALUES (p_coach)
  ON CONFLICT (coach_id) DO UPDATE SET status = 'active', last_error = NULL;
  SELECT * INTO t FROM public.calendar_tokens WHERE coach_id = p_coach FOR UPDATE;
  IF t.coach_id IS NULL THEN
    IF p_refresh IS NULL THEN RAISE EXCEPTION 'Jeton de rafraîchissement absent'; END IF;
    INSERT INTO public.calendar_tokens (coach_id, access_secret_id, refresh_secret_id, access_expires_at)
    VALUES (p_coach,
      vault.create_secret(p_access, 'calendar_access_' || p_coach, 'Agenda du coach, jeton d''accès'),
      vault.create_secret(p_refresh, 'calendar_refresh_' || p_coach, 'Agenda du coach, jeton de rafraîchissement'),
      p_expires_at);
  ELSE
    PERFORM vault.update_secret(t.access_secret_id, p_access);
    IF p_refresh IS NOT NULL THEN PERFORM vault.update_secret(t.refresh_secret_id, p_refresh); END IF;
    UPDATE public.calendar_tokens SET access_expires_at = p_expires_at, updated_at = now() WHERE coach_id = p_coach;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.calendar_token_read(p_coach uuid)
RETURNS TABLE (access_token text, refresh_token text, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, vault AS $$
  SELECT (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id = t.access_secret_id),
         (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id = t.refresh_secret_id),
         t.access_expires_at
    FROM public.calendar_tokens t WHERE t.coach_id = p_coach;
$$;

/*
  Agenda choisi : les rendez-vous à venir s'y écrivent. Changer d'agenda laisse
  l'ancien tel quel. Reprendre le même (reconnexion) garde les liens.
*/
CREATE OR REPLACE FUNCTION public.calendar_choose(p_coach uuid, p_calendar_id text, p_name text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a     public.appointments;
  v_old text;
BEGIN
  SELECT calendar_id INTO v_old FROM public.calendar_connections WHERE coach_id = p_coach FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agenda non connecté' USING ERRCODE = '42501'; END IF;
  IF v_old IS DISTINCT FROM p_calendar_id THEN
    -- Le verrou tombe : un passage en cours sur l'ancien agenda n'écrira plus ses heures prises.
    UPDATE public.calendar_connections SET last_pull_at = NULL, last_attempt_at = NULL, locked_until = NULL, lock_token = NULL WHERE coach_id = p_coach;
    DELETE FROM public.calendar_busy WHERE coach_id = p_coach;
  END IF;
  UPDATE public.calendar_connections SET calendar_id = p_calendar_id, calendar_name = left(p_name, 200) WHERE coach_id = p_coach;
  IF v_old <> p_calendar_id OR EXISTS (SELECT 1 FROM public.appointment_calendar WHERE coach_id = p_coach AND calendar_id <> p_calendar_id) THEN
    DELETE FROM public.appointment_calendar WHERE coach_id = p_coach AND calendar_id <> p_calendar_id;
    UPDATE public.appointment_series SET calendar_event_id = NULL WHERE coach_id = p_coach AND calendar_event_id IS NOT NULL;
  END IF;
  -- Annulé pendant une déconnexion : son événement est encore là, à effacer.
  FOR a IN SELECT * FROM public.appointments x
            WHERE x.coach_id = p_coach AND x.starts_at > now()
              AND (x.status IN ('propose', 'confirme', 'refuse')
                   OR (x.status = 'annule' AND EXISTS (SELECT 1 FROM public.appointment_calendar l WHERE l.appointment_id = x.id))) LOOP
    PERFORM public._calendar_mark(a);
  END LOOP;
END;
$$;

/* Les événements déjà écrits restent dans l'agenda du coach. */
CREATE OR REPLACE FUNCTION public.calendar_disconnect(p_coach uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.calendar_connections WHERE coach_id = p_coach;
  DELETE FROM public.appointment_calendar WHERE coach_id = p_coach AND (synced_from IS NULL OR appointment_id IS NULL);
  UPDATE public.coach_booking_settings SET video_mode = 'lien' WHERE coach_id = p_coach AND video_mode = 'meet';
END;
$$;

-- ─────────────────────── Synchronisation (service_role) ───────────────────────

/*
  Agendas à synchroniser, réservés deux minutes : deux passages simultanés ne se
  marchent pas dessus. p_coach : tout de suite, sans attendre les cinq minutes.
*/
CREATE OR REPLACE FUNCTION public.calendar_claim(p_coach uuid DEFAULT NULL, p_limit integer DEFAULT 10)
RETURNS TABLE (coach_id uuid, calendar_id text, lock_token uuid)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH due AS (
    SELECT c.coach_id FROM public.calendar_connections c
     WHERE c.status = 'active' AND c.calendar_id IS NOT NULL
       AND (c.locked_until IS NULL OR c.locked_until < now())
       AND CASE WHEN p_coach IS NOT NULL THEN c.coach_id = p_coach
           ELSE coalesce(c.last_attempt_at, '-infinity') < now() - interval '4 minutes'
             OR EXISTS (SELECT 1 FROM public.appointment_calendar l WHERE l.coach_id = c.coach_id AND l.rev > l.done_rev AND l.next_try_at <= now()) END
     ORDER BY c.last_attempt_at NULLS FIRST LIMIT greatest(least(p_limit, 50), 1)
     FOR UPDATE SKIP LOCKED)
  UPDATE public.calendar_connections c
     SET locked_until = now() + interval '2 minutes', lock_token = gen_random_uuid(), last_attempt_at = now()
    FROM due WHERE c.coach_id = due.coach_id
  RETURNING c.coach_id, c.calendar_id, c.lock_token;
$$;

/* Fin d'un passage. p_error nul = tout est lu. */
CREATE OR REPLACE FUNCTION public.calendar_release(p_coach uuid, p_token uuid, p_error text DEFAULT NULL, p_reconnect boolean DEFAULT false)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.calendar_connections
     SET locked_until = NULL, lock_token = NULL, last_error = left(p_error, 300),
         status = CASE WHEN p_reconnect THEN 'reconnect' ELSE status END
   WHERE coach_id = p_coach AND lock_token = p_token;
$$;

/* Tout ce qui relie un coach à son agenda : rendez-vous à venir, et événements à effacer. */
CREATE OR REPLACE FUNCTION public.calendar_links(p_coach uuid)
RETURNS TABLE (
  id uuid, appointment_id uuid, event_id text, adopted boolean, rev bigint, due boolean,
  synced_from timestamptz, synced_to timestamptz,
  status text, starts_at timestamptz, ends_at timestamptz, timezone text, title text, first_name text,
  video_mode text, video_url text, series_id uuid, series_event_id text, series_day date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.id, l.appointment_id, l.event_id, l.adopted, l.rev, l.rev > l.done_rev AND l.next_try_at <= now(),
         l.synced_from, l.synced_to,
         coalesce(a.status, 'annule'), a.starts_at, a.ends_at, a.timezone, a.title,
         (SELECT coalesce(nullif(btrim(p.first_name), ''), nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'Athlète') FROM public.profiles p WHERE p.id = a.athlete_id),
         a.video_mode, a.video_url, s.id, s.calendar_event_id, a.series_day
    FROM public.appointment_calendar l
    LEFT JOIN public.appointments a ON a.id = l.appointment_id
    LEFT JOIN public.appointment_series s ON s.id = a.series_id
   WHERE l.coach_id = p_coach
     AND (l.rev > l.done_rev OR (a.status IN ('propose', 'confirme', 'refuse') AND a.ends_at > now()))
   ORDER BY a.starts_at NULLS FIRST LIMIT 500;
$$;

CREATE OR REPLACE FUNCTION public.calendar_pushed(p_link uuid, p_rev bigint, p_event_id text, p_from timestamptz, p_to timestamptz, p_video_url text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_appt uuid;
BEGIN
  UPDATE public.appointment_calendar
     SET done_rev = greatest(done_rev, p_rev), event_id = coalesce(p_event_id, event_id),
         synced_from = p_from, synced_to = p_to, attempts = 0, last_error = NULL
   WHERE id = p_link RETURNING appointment_id INTO v_appt;
  UPDATE public.appointments SET video_url = p_video_url
   WHERE id = v_appt AND video_mode = 'meet' AND video_url IS DISTINCT FROM p_video_url
     AND p_video_url ~ '^https://[^[:space:]]+$' AND length(p_video_url) <= 500;
END;
$$;

/* Échec : nouvel essai après 2, 4, 8… minutes, une heure au plus. */
CREATE OR REPLACE FUNCTION public.calendar_push_failed(p_link uuid, p_error text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.appointment_calendar
     SET attempts = least(attempts + 1, 100), last_error = left(p_error, 300),
         next_try_at = now() + make_interval(mins => least(power(2, least(attempts + 1, 6))::int, 60))
   WHERE id = p_link;
$$;

/* Heures prises, remplacées d'un bloc. p_busy : [{id, from, to}], date seule = journée entière. */
CREATE OR REPLACE FUNCTION public.calendar_pulled(p_coach uuid, p_token uuid, p_busy jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tz text;
BEGIN
  PERFORM 1 FROM public.calendar_connections WHERE coach_id = p_coach AND lock_token = p_token FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT coalesce((SELECT timezone FROM public.coach_booking_settings WHERE coach_id = p_coach), 'Europe/Paris') INTO v_tz;
  DELETE FROM public.calendar_busy WHERE coach_id = p_coach;
  INSERT INTO public.calendar_busy (coach_id, event_id, starts_at, ends_at)
  SELECT p_coach, x.id, x.f, x.t FROM (
    SELECT b ->> 'id' AS id,
           CASE WHEN length(b ->> 'from') = 10 THEN (b ->> 'from')::date::timestamp AT TIME ZONE v_tz ELSE (b ->> 'from')::timestamptz END AS f,
           CASE WHEN length(b ->> 'to')   = 10 THEN (b ->> 'to')::date::timestamp   AT TIME ZONE v_tz ELSE (b ->> 'to')::timestamptz END AS t
      FROM jsonb_array_elements(p_busy) b) x
   WHERE x.t > x.f
  ON CONFLICT DO NOTHING;
  UPDATE public.calendar_connections SET last_pull_at = now() WHERE coach_id = p_coach;
END;
$$;

/*
  Le coach a déplacé l'événement dans son agenda. Appliqué seulement si Agon n'a
  pas bougé de son côté depuis la dernière synchro (sinon Agon gagne et réécrit).
  Nouvelle heure = l'athlète doit répondre de nouveau. Durée seule : rien à redemander.
*/
CREATE OR REPLACE FUNCTION public.calendar_event_moved(p_link uuid, p_from timestamptz, p_to timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  l     public.appointment_calendar;
  a     public.appointments;
  v_old timestamptz;
BEGIN
  SELECT * INTO l FROM public.appointment_calendar WHERE id = p_link;
  IF l.appointment_id IS NULL THEN RETURN false; END IF;
  PERFORM public._appointment_lock(l.coach_id);
  SELECT * INTO l FROM public.appointment_calendar WHERE id = p_link FOR UPDATE;
  SELECT * INTO a FROM public.appointments WHERE id = l.appointment_id FOR UPDATE;
  IF a.id IS NULL OR a.status NOT IN ('propose', 'confirme', 'refuse')
     OR a.starts_at IS DISTINCT FROM coalesce(l.synced_from, a.starts_at) OR a.ends_at IS DISTINCT FROM coalesce(l.synced_to, a.ends_at)
     OR (a.starts_at = p_from AND a.ends_at = p_to)
     OR p_from <= now() OR p_to - p_from NOT BETWEEN interval '10 minutes' AND interval '4 hours' THEN
    RETURN false;
  END IF;
  v_old := a.starts_at;
  -- D'abord l'heure commune : le déclencheur qui suit ne doit pas la voir comme un écart.
  UPDATE public.appointment_calendar SET synced_from = p_from, synced_to = p_to WHERE id = l.id;
  IF p_from = a.starts_at THEN
    UPDATE public.appointments SET ends_at = p_to, updated_at = now() WHERE id = a.id;
    RETURN true;
  END IF;
  UPDATE public.appointments
     SET starts_at = p_from, ends_at = p_to, status = 'propose', proposed_at = now(), responded_at = NULL, reply_note = NULL,
         nudged_at = NULL, coach_warned_at = NULL, reminded_at = NULL, updated_at = now()
   WHERE id = a.id RETURNING * INTO a;
  INSERT INTO public.appointment_history (appointment_id, athlete_id, actor_id, action, old_starts_at, starts_at, notify_id)
  VALUES (a.id, a.athlete_id, a.coach_id, 'deplace', v_old, a.starts_at, a.athlete_id);
  RETURN true;
EXCEPTION WHEN exclusion_violation THEN
  RETURN false;
END;
$$;

/* Le coach a supprimé l'événement : le rendez-vous est annulé, l'athlète prévenu s'il l'attendait. */
CREATE OR REPLACE FUNCTION public.calendar_event_deleted(p_link uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  l       public.appointment_calendar;
  a       public.appointments;
  v_quiet boolean;
BEGIN
  SELECT * INTO l FROM public.appointment_calendar WHERE id = p_link;
  IF l.id IS NULL THEN RETURN; END IF;
  PERFORM public._appointment_lock(l.coach_id);
  SELECT * INTO a FROM public.appointments WHERE id = l.appointment_id FOR UPDATE;
  IF a.status IN ('propose', 'confirme', 'refuse') THEN
    -- Proposition pas encore annoncée : ni proposition, ni annulation.
    UPDATE public.appointment_history SET notified_at = now()
     WHERE appointment_id = a.id AND action = 'propose' AND notify_id = a.athlete_id AND notified_at IS NULL;
    v_quiet := FOUND OR a.status = 'refuse';
    UPDATE public.appointments SET status = 'annule', updated_at = now() WHERE id = a.id;
    INSERT INTO public.appointment_history (appointment_id, athlete_id, actor_id, action, starts_at, notify_id)
    VALUES (a.id, a.athlete_id, a.coach_id, 'annule', a.starts_at, CASE WHEN NOT v_quiet THEN a.athlete_id END);
  END IF;
  UPDATE public.appointment_calendar SET done_rev = rev, attempts = 0, last_error = NULL WHERE id = l.id;
END;
$$;

/* La série n'existe plus dans l'agenda : Agon cesse de proposer ses dates. */
CREATE OR REPLACE FUNCTION public.calendar_series_ended(p_series uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.appointment_series SET active = false WHERE id = p_series AND calendar_event_id IS NOT NULL;
$$;

/*
  Reprend un événement (ou une série hebdomadaire) que le coach avait déjà dans
  son agenda, pour l'athlète qu'IL choisit. Rien n'est créé en double : si Agon
  avait déjà ce rendez-vous, c'est l'événement du coach qui reste.
*/
CREATE OR REPLACE FUNCTION public.calendar_adopt(
  p_coach uuid, p_athlete uuid, p_event_id text, p_from timestamptz, p_to timestamptz, p_confirmed boolean,
  p_video_url text DEFAULT NULL, p_master text DEFAULT NULL, p_interval integer DEFAULT 1)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_set  public.coach_booking_settings;
  v_tz   text;
  v_cal  text;
  v_mode text;
  v_url  text;
  a      public.appointments;
  s      public.appointment_series;
  v_new  boolean := false;
BEGIN
  IF NOT coalesce(public._coach_follows(p_coach, p_athlete), false) THEN
    RAISE EXCEPTION 'Ce n''est pas ton athlète' USING ERRCODE = '42501';
  END IF;
  IF p_from <= now() THEN RAISE EXCEPTION 'Cette heure est déjà passée' USING ERRCODE = 'RDV04'; END IF;
  PERFORM public._appointment_lock(p_coach);
  SELECT calendar_id INTO v_cal FROM public.calendar_connections WHERE coach_id = p_coach;
  IF v_cal IS NULL THEN RAISE EXCEPTION 'Agenda non connecté' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.appointment_calendar WHERE coach_id = p_coach AND event_id = p_event_id)
     OR (p_master IS NOT NULL AND EXISTS (SELECT 1 FROM public.appointment_series WHERE coach_id = p_coach AND calendar_event_id = p_master AND active)) THEN
    RAISE EXCEPTION 'Déjà relié' USING ERRCODE = 'RDV05';
  END IF;
  SELECT * INTO v_set FROM public.coach_booking_settings WHERE coach_id = p_coach;
  v_tz   := coalesce(v_set.timezone, 'Europe/Paris');
  v_mode := CASE WHEN p_video_url IS NOT NULL THEN 'meet' ELSE coalesce(v_set.video_mode, 'lien') END;
  v_url  := coalesce(p_video_url, CASE WHEN v_mode = 'lien' THEN v_set.video_url END);

  IF p_master IS NOT NULL THEN
    -- Même répétition déjà posée dans Agon : on la relie au lieu d'en ajouter une.
    UPDATE public.appointment_series SET calendar_event_id = p_master
     WHERE id = (SELECT id FROM public.appointment_series x
                  WHERE x.coach_id = p_coach AND x.athlete_id = p_athlete AND x.active AND x.calendar_event_id IS NULL
                    AND x.local_time = (p_from AT TIME ZONE v_tz)::time AND extract(isodow FROM x.first_day) = extract(isodow FROM p_from AT TIME ZONE v_tz)
                  LIMIT 1)
     RETURNING * INTO s;
    IF s.id IS NULL THEN
      INSERT INTO public.appointment_series (coach_id, athlete_id, title, first_day, local_time, timezone, duration_min, video_mode, video_url, interval_weeks, calendar_event_id)
      VALUES (p_coach, p_athlete, 'Point hebdo', (p_from AT TIME ZONE v_tz)::date, (p_from AT TIME ZONE v_tz)::time, v_tz,
              (extract(epoch FROM p_to - p_from) / 60)::int, v_mode, v_url, p_interval, p_master)
      RETURNING * INTO s;
      PERFORM public._appointment_series_fill(now(), s.id);
    ELSE
      -- Dates déjà écrites par Agon : son événement s'efface, celui de la série prend la place.
      INSERT INTO public.appointment_calendar (coach_id, calendar_id, event_id)
      SELECT l.coach_id, l.calendar_id, l.event_id || 'x' FROM public.appointment_calendar l JOIN public.appointments x ON x.id = l.appointment_id
       WHERE x.series_id = s.id AND x.starts_at > now() AND NOT l.adopted AND l.synced_from IS NOT NULL;
      UPDATE public.appointment_calendar l SET event_id = NULL, adopted = true, synced_from = NULL, synced_to = NULL, rev = l.rev + 1, attempts = 0, next_try_at = now()
        FROM public.appointments x WHERE x.id = l.appointment_id AND x.series_id = s.id AND x.starts_at > now() AND NOT l.adopted;
      UPDATE public.appointment_calendar SET event_id = left(event_id, -1)
       WHERE coach_id = p_coach AND appointment_id IS NULL AND event_id LIKE 'agon%x';
    END IF;
    RETURN s.id;
  END IF;

  SELECT * INTO a FROM public.appointments
   WHERE coach_id = p_coach AND athlete_id = p_athlete AND starts_at = p_from AND status IN ('propose', 'confirme', 'refuse') LIMIT 1;
  IF a.id IS NULL THEN
    v_new := true;
    INSERT INTO public.appointments (coach_id, athlete_id, title, starts_at, ends_at, timezone, status, video_mode, video_url, responded_at)
    VALUES (p_coach, p_athlete, 'Point hebdo', p_from, p_to, v_tz, CASE WHEN p_confirmed THEN 'confirme' ELSE 'propose' END, v_mode, v_url, CASE WHEN p_confirmed THEN now() END)
    RETURNING * INTO a;
    INSERT INTO public.appointment_history (appointment_id, athlete_id, actor_id, action, starts_at, notify_id)
    VALUES (a.id, a.athlete_id, p_coach, 'propose', a.starts_at, CASE WHEN NOT p_confirmed THEN a.athlete_id END);
  END IF;
  -- L'événement qu'Agon avait déjà écrit pour ce rendez-vous s'efface.
  IF NOT v_new THEN
    UPDATE public.appointment_calendar SET appointment_id = NULL, rev = rev + 1, attempts = 0, next_try_at = now()
     WHERE appointment_id = a.id AND synced_from IS NOT NULL;
  END IF;
  DELETE FROM public.appointment_calendar WHERE appointment_id = a.id;
  INSERT INTO public.appointment_calendar (coach_id, appointment_id, calendar_id, event_id, adopted, synced_from, synced_to)
  VALUES (p_coach, a.id, v_cal, p_event_id, true, a.starts_at, a.ends_at);
  RETURN a.id;
EXCEPTION
  WHEN exclusion_violation THEN RAISE EXCEPTION 'Ce créneau n''est plus libre' USING ERRCODE = 'RDV01';
  WHEN unique_violation THEN RAISE EXCEPTION 'Déjà relié' USING ERRCODE = 'RDV05';
END;
$$;

-- ─────────────────────────── Ce que voit l'app ───────────────────────────

/* État de l'agenda du coach connecté. late = « Agenda pas à jour ». Aucune ligne : pas d'agenda. */
CREATE OR REPLACE FUNCTION public.calendar_status()
RETURNS TABLE (status text, calendar_id text, calendar_name text, last_pull_at timestamptz, pending integer, late boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.status, c.calendar_id, c.calendar_name, c.last_pull_at, p.n,
         c.status = 'reconnect' OR p.failed > 0 OR (c.last_error IS NOT NULL AND p.n > 0)
           OR (c.calendar_id IS NOT NULL AND coalesce(c.last_pull_at, c.connected_at) < now() - interval '30 minutes')
    FROM public.calendar_connections c
    CROSS JOIN LATERAL (SELECT count(*)::int AS n, count(*) FILTER (WHERE l.attempts > 0) AS failed
                          FROM public.appointment_calendar l WHERE l.coach_id = c.coach_id AND l.rev > l.done_rev) p
   WHERE c.coach_id = auth.uid();
$$;

/*
  Agenda à relire pour ce rendez-vous, ou avant de réserver avec ce coach : son
  coach_id, ou NULL (pas d'agenda, relu il y a moins de 20 s, ou pas concerné).
*/
CREATE OR REPLACE FUNCTION public.calendar_sync_target(p_coach uuid DEFAULT NULL, p_appointment uuid DEFAULT NULL)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH who AS (
    SELECT CASE WHEN p_appointment IS NOT NULL THEN
             (SELECT a.coach_id FROM public.appointments a WHERE a.id = p_appointment AND (a.athlete_id = auth.uid() OR public.is_coach_of(a.athlete_id)))
           ELSE (SELECT p_coach WHERE p_coach = auth.uid() OR public._coach_follows(p_coach, auth.uid())) END AS id)
  SELECT c.coach_id FROM who JOIN public.calendar_connections c ON c.coach_id = who.id
   WHERE c.status = 'active' AND c.calendar_id IS NOT NULL
     AND (coalesce(c.last_attempt_at, '-infinity') < now() - interval '20 seconds'
          OR EXISTS (SELECT 1 FROM public.appointment_calendar l WHERE l.coach_id = c.coach_id AND l.rev > l.done_rev AND l.next_try_at <= now()));
$$;

-- ─────────────────────────── Passage régulier ───────────────────────────

CREATE OR REPLACE FUNCTION public.trigger_google_calendar()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, net, vault, extensions AS $$
DECLARE
  v_url text;
  v_key text;
BEGIN
  DELETE FROM public.calendar_oauth_states WHERE created_at < now() - interval '1 hour';
  -- Aucun agenda connecté : pas un appel.
  IF NOT EXISTS (SELECT 1 FROM public.calendar_connections WHERE status = 'active' AND calendar_id IS NOT NULL) THEN RETURN; END IF;
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'project_url';
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'service_role_key';
  IF v_url IS NULL OR v_key IS NULL THEN
    RAISE WARNING 'trigger_google_calendar : secrets absents du Vault, rien envoyé.';
    RETURN;
  END IF;
  PERFORM net.http_post(
    url := v_url || '/functions/v1/google-calendar',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{"action": "run"}'::jsonb,
    timeout_milliseconds := 60000);
EXCEPTION
  WHEN undefined_function OR undefined_table OR invalid_schema_name THEN
    RAISE WARNING 'trigger_google_calendar : pg_net ou Vault indisponible.';
END;
$$;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'google-calendar') THEN PERFORM cron.unschedule('google-calendar'); END IF;
  PERFORM cron.schedule('google-calendar', '*/5 * * * *', 'SELECT public.trigger_google_calendar()');
EXCEPTION WHEN undefined_table OR invalid_schema_name OR undefined_function THEN
  RAISE WARNING 'pg_cron absent : google-calendar non planifié.';
END;
$do$;

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    '_calendar_blind(uuid, timestamptz)', '_calendar_event_id(uuid)', '_calendar_mark(public.appointments)', 'tg_appointment_calendar()',
    'trigger_google_calendar()', '_coach_busy(uuid, timestamptz, timestamptz, uuid)', '_free_slots(uuid, integer, uuid, timestamptz)']
  LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon, authenticated';
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'calendar_state_consume(text, uuid)', 'calendar_token_write(uuid, text, text, timestamptz)', 'calendar_token_read(uuid)',
    'calendar_choose(uuid, text, text)', 'calendar_disconnect(uuid)', 'calendar_claim(uuid, integer)', 'calendar_release(uuid, uuid, text, boolean)',
    'calendar_links(uuid)', 'calendar_pushed(uuid, bigint, text, timestamptz, timestamptz, text)', 'calendar_push_failed(uuid, text)',
    'calendar_pulled(uuid, uuid, jsonb)', 'calendar_event_moved(uuid, timestamptz, timestamptz)', 'calendar_event_deleted(uuid)', 'calendar_series_ended(uuid)',
    'calendar_adopt(uuid, uuid, text, timestamptz, timestamptz, boolean, text, text, integer)']
  LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO service_role';
  END LOOP;
  FOREACH f IN ARRAY ARRAY['calendar_status()', 'calendar_sync_target(uuid, uuid)']
  LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO authenticated';
  END LOOP;
END;
$do$;
