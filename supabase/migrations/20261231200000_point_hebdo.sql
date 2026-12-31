/*
  Point hebdo automatique (lot 3 des rendez-vous).

  Une répétition se règle : jour, heure, durée, fréquence, délai de proposition,
  pause et date de reprise. Ce que chaque semaine devient reste dans appointments :
  régler la répétition ne touche jamais une date déjà proposée ou confirmée,
  sauf la pause, qui retire les dates encore sans accord.

  appointment_series.paused_until : première date de nouveau possible.
  'infinity' = en pause sans date de reprise. NULL = pas de pause.

  Codes : RDV06 = le jour et l'heure se changent dans l'agenda du coach.
*/

ALTER TABLE public.appointment_series ADD COLUMN IF NOT EXISTS paused_until date;
COMMENT ON COLUMN public.appointment_series.paused_until IS 'Pause : aucune date avant ce jour. infinity = jusqu''à nouvel ordre. NULL = pas de pause.';
COMMENT ON COLUMN public.appointment_series.first_day IS 'Départ du rythme : les dates tombent tous les interval_weeks à partir de ce jour.';

/* Première date du rythme strictement après p_after. */
CREATE OR REPLACE FUNCTION public._series_next_day(p_first date, p_weeks integer, p_after date)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN p_after IS NULL OR p_after < p_first THEN p_first
              ELSE p_first + ((p_after - p_first) / (7 * p_weeks) + 1) * 7 * p_weeks END;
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
    CONTINUE WHEN s.paused_until = 'infinity';
    SELECT max(series_day) INTO v_day FROM public.appointments WHERE series_id = s.id;
    v_day := public._series_next_day(s.first_day, s.interval_weeks, greatest(v_day, s.paused_until - 1));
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

/*
  Ce qui occupe un coach. En plus du lot 2 : l'heure habituelle d'un point hebdo,
  même pas encore proposée, n'est pas offerte à un autre athlète. Une série reprise
  de l'agenda y est déjà, avec ses exceptions : c'est l'agenda qui fait foi.
*/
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
     AND NOT EXISTS (SELECT 1 FROM public.appointment_calendar l WHERE l.coach_id = b.coach_id AND l.event_id = b.event_id)
  UNION ALL
  SELECT o.t, o.t + make_interval(mins => s.duration_min), 'habituel', s.athlete_id
    FROM public.appointment_series s
    CROSS JOIN LATERAL (SELECT max(x.series_day) AS last_day FROM public.appointments x WHERE x.series_id = s.id) m
    CROSS JOIN LATERAL generate_series((p_from AT TIME ZONE s.timezone)::date - 1, (p_to AT TIME ZONE s.timezone)::date, interval '1 day') g(d)
    CROSS JOIN LATERAL (SELECT (g.d::date + s.local_time) AT TIME ZONE s.timezone AS t) o
   WHERE s.coach_id = p_coach AND s.active AND s.calendar_event_id IS NULL
     AND g.d::date >= greatest(s.first_day, s.paused_until, m.last_day + 1)
     AND (g.d::date - s.first_day) % (7 * s.interval_weeks) = 0
     AND o.t < p_to AND o.t + make_interval(mins => s.duration_min) > p_from;
$$;

/* La répétition, verrouillée, si l'appelant suit l'athlète. */
CREATE OR REPLACE FUNCTION public._series_for(p_series uuid)
RETURNS public.appointment_series LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.appointment_series;
BEGIN
  SELECT * INTO s FROM public.appointment_series WHERE id = p_series AND active;
  IF s.id IS NULL OR auth.uid() IS NULL OR s.athlete_id = auth.uid() OR NOT public.is_coach_of(s.athlete_id) THEN
    RAISE EXCEPTION 'Répétition introuvable' USING ERRCODE = '42501';
  END IF;
  PERFORM public._appointment_lock(s.coach_id);
  SELECT * INTO s FROM public.appointment_series WHERE id = p_series FOR UPDATE;
  RETURN s;
END;
$$;

/*
  Crée (p_series NULL) ou règle un point hebdo. p_first_day : prochaine date voulue.
  Les dates déjà proposées ne bougent pas ; la suite prend le nouveau rythme.
*/
CREATE OR REPLACE FUNCTION public.appointment_series_save(
  p_series uuid, p_athlete uuid, p_first_day date, p_time time, p_minutes integer, p_weeks integer, p_lead_days integer,
  p_title text, p_timezone text, p_video_mode text, p_video_url text DEFAULT NULL, p_note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s       public.appointment_series;
  v_tz    text := public._valid_timezone(p_timezone);
  v_title text := btrim(p_title);
  v_url   text := nullif(btrim(p_video_url), '');
  v_note  text := nullif(btrim(p_note), '');
BEGIN
  -- Refusé ici : sinon c'est le passage horaire qui échouerait, pour tout le monde.
  IF p_minutes NOT BETWEEN 10 AND 240 OR coalesce(length(v_title), 0) NOT BETWEEN 1 AND 80 OR length(v_note) > 500
     OR p_video_mode NOT IN ('lien', 'telephone', 'meet') OR length(v_url) > 500 OR v_url !~ '^https://[^[:space:]]+$' THEN
    RAISE EXCEPTION 'Réglage invalide' USING ERRCODE = '23514';
  END IF;
  IF p_series IS NULL THEN
    IF auth.uid() IS NULL OR p_athlete = auth.uid() OR NOT coalesce(public.is_coach_of(p_athlete), false) THEN
      RAISE EXCEPTION 'Ce n''est pas ton athlète' USING ERRCODE = '42501';
    END IF;
    PERFORM public._appointment_lock(auth.uid());
  ELSE
    s := public._series_for(p_series);
    IF s.calendar_event_id IS NOT NULL
       AND (p_time <> s.local_time OR p_minutes <> s.duration_min OR p_weeks <> s.interval_weeks
            OR (p_first_day - s.first_day) % (7 * s.interval_weeks) <> 0) THEN
      RAISE EXCEPTION 'Le jour et l''heure se changent dans l''agenda' USING ERRCODE = 'RDV06';
    END IF;
  END IF;
  IF (p_first_day + p_time) AT TIME ZONE v_tz <= now() AND s.calendar_event_id IS NULL THEN
    RAISE EXCEPTION 'Cette heure est déjà passée' USING ERRCODE = 'RDV04';
  END IF;
  IF p_series IS NULL THEN
    INSERT INTO public.appointment_series (coach_id, athlete_id, title, first_day, local_time, timezone, duration_min, video_mode, video_url, note, interval_weeks, lead_days)
    VALUES (auth.uid(), p_athlete, v_title, p_first_day, p_time, v_tz, p_minutes, p_video_mode, v_url, v_note, p_weeks, p_lead_days)
    RETURNING * INTO s;
  ELSE
    UPDATE public.appointment_series
       SET title = v_title, video_mode = p_video_mode, video_url = v_url, note = v_note, lead_days = p_lead_days,
           first_day      = CASE WHEN calendar_event_id IS NULL THEN p_first_day ELSE first_day END,
           local_time     = p_time, duration_min = p_minutes, interval_weeks = p_weeks,
           timezone       = CASE WHEN calendar_event_id IS NULL THEN v_tz ELSE timezone END
     WHERE id = s.id;
  END IF;
  PERFORM public._appointment_series_fill(now(), s.id);
  RETURN s.id;
END;
$$;

/*
  Pause, jusqu'à p_resume ou jusqu'à nouvel ordre. Les dates sans accord d'ici la
  reprise sont annulées ; un rendez-vous confirmé reste. Rend le nombre de dates annulées.
*/
CREATE OR REPLACE FUNCTION public.appointment_series_pause(p_series uuid, p_resume date DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s       public.appointment_series;
  a       public.appointments;
  v_quiet boolean;
  n       integer := 0;
BEGIN
  s := public._series_for(p_series);
  IF p_resume <= (now() AT TIME ZONE s.timezone)::date THEN
    RAISE EXCEPTION 'Cette date est déjà passée' USING ERRCODE = 'RDV04';
  END IF;
  UPDATE public.appointment_series SET paused_until = coalesce(p_resume, 'infinity') WHERE id = s.id RETURNING * INTO s;
  FOR a IN SELECT * FROM public.appointments
            WHERE series_id = s.id AND status IN ('propose', 'refuse') AND starts_at > now() AND series_day < s.paused_until
            ORDER BY starts_at FOR UPDATE LOOP
    -- Proposition pas encore annoncée : ni proposition, ni annulation.
    UPDATE public.appointment_history SET notified_at = now()
     WHERE appointment_id = a.id AND action = 'propose' AND notify_id = a.athlete_id AND notified_at IS NULL;
    v_quiet := FOUND OR a.status = 'refuse';
    UPDATE public.appointments SET status = 'annule', updated_at = now() WHERE id = a.id;
    PERFORM public._appointment_log(a, 'annule', NULL, CASE WHEN NOT v_quiet THEN a.athlete_id END);
    n := n + 1;
  END LOOP;
  PERFORM public._appointment_series_fill(now(), s.id);
  RETURN n;
END;
$$;

CREATE OR REPLACE FUNCTION public.appointment_series_resume(p_series uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.appointment_series;
BEGIN
  s := public._series_for(p_series);
  UPDATE public.appointment_series SET paused_until = NULL WHERE id = s.id;
  PERFORM public._appointment_series_fill(now(), s.id);
END;
$$;

-- ─────────────────────────── Droits ───────────────────────────

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['_series_next_day(date, integer, date)', '_series_for(uuid)', '_appointment_series_fill(timestamptz, uuid)',
    '_coach_busy(uuid, timestamptz, timestamptz, uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['appointment_series_save(uuid, uuid, date, time, integer, integer, integer, text, text, text, text, text)',
    'appointment_series_pause(uuid, date)', 'appointment_series_resume(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
END;
$do$;
