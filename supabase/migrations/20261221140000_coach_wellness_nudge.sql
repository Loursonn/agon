/*
  Relance manuelle du wellness par le coach (décision d'Hugo, 2026-12-21).

  Le coach voit « wellness pas encore rempli » (Santé, téléphone, accueil) et
  peut envoyer une notification « Ton coach attend ton wellness » à l'athlète.
  - au plus 1 par minute et par athlète ;
  - hors plafond des 3 envois automatiques par jour (kind 'nudge' exclu du compte) ;
  - réservée au coach de l'athlète (référent ou co-coach : is_coach_of) ;
  - respecte le réglage de l'athlète (notifications wellness coupées → rien).

  notification_coach_nudge() est appelée par l'Edge Function
  notifications-dispatch avec le JWT du coach (auth.uid() = le coach), réserve
  la ligne de notification_log et la renvoie ; la fonction envoie ensuite.
*/

ALTER TABLE public.notification_log DROP CONSTRAINT IF EXISTS notification_log_kind_check;
ALTER TABLE public.notification_log ADD CONSTRAINT notification_log_kind_check
  CHECK (kind IN ('morning', 'wellness2', 'evening', 'coach', 'watch', 'test', 'nudge'));

-- Le plafond de 3 par jour ne compte plus les relances manuelles.
CREATE OR REPLACE FUNCTION public.notification_claim_due(p_now timestamptz DEFAULT now())
RETURNS TABLE (log_id uuid, user_id uuid, slot text, kind text, parts jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_local   timestamp := p_now AT TIME ZONE 'Europe/Paris';
  v_today   date := v_local::date;
  v_minute  int := extract(hour FROM v_local)::int * 60 + extract(minute FROM v_local)::int;
  v_day0    timestamptz := v_today::timestamp AT TIME ZONE 'Europe/Paris';
  u         record;
  v_count   int;
  v_parts   jsonb;
  v_ids     uuid[];
  v_log     uuid;
BEGIN
  -- Événements d'un type coupé ou périmés : clos sans envoi.
  UPDATE public.notification_events e SET sent_at = p_now
   WHERE e.sent_at IS NULL
     AND (e.created_at < p_now - interval '36 hours'
          OR EXISTS (SELECT 1 FROM public.notification_settings s
                      WHERE s.user_id = e.user_id
                        AND ((e.kind = 'coach_feedback' AND NOT s.coach_feedback)
                          OR (e.kind = 'program' AND NOT s.program)
                          OR (e.kind = 'watch' AND NOT s.watch))));

  IF v_minute < 7 * 60 OR v_minute >= 21 * 60 THEN
    RETURN;
  END IF;

  FOR u IN
    SELECT p.id,
           coalesce(s.wellness, true)       AS st_wellness,
           coalesce(s.missed_workout, true) AS st_missed,
           coalesce(s.upcoming, true)       AS st_upcoming
      FROM public.profiles p
      LEFT JOIN public.notification_settings s ON s.user_id = p.id
     WHERE p.role IN ('athlete', 'coach_athlete')
       AND EXISTS (SELECT 1 FROM public.push_subscriptions ps WHERE ps.user_id = p.id)
  LOOP
    SELECT count(*) INTO v_count FROM public.notification_log l
     WHERE l.user_id = u.id AND l.kind NOT IN ('test', 'nudge') AND l.sent_at >= v_day0
       AND coalesce(l.delivered, 1) > 0;

    -- ── Retour du coach ──
    IF v_count < 3 AND NOT EXISTS (
         SELECT 1 FROM public.notification_log l
          WHERE l.user_id = u.id AND l.kind = 'coach' AND l.sent_at > p_now - interval '60 minutes') THEN
      SELECT array_agg(e.id), jsonb_build_object(
               'count', count(*),
               'authors', coalesce(jsonb_agg(DISTINCT e.source) FILTER (WHERE e.source IS NOT NULL), '[]'::jsonb))
        INTO v_ids, v_parts
        FROM public.notification_events e
       WHERE e.user_id = u.id AND e.kind = 'coach_feedback' AND e.sent_at IS NULL;
      IF v_ids IS NOT NULL THEN
        INSERT INTO public.notification_log (user_id, slot, kind, parts, sent_at)
        VALUES (u.id, 'coach:' || to_char(v_local, 'YYYY-MM-DD"T"HH24:MI'), 'coach', v_parts, p_now)
        ON CONFLICT ON CONSTRAINT notification_log_user_id_slot_key DO NOTHING
        RETURNING id INTO v_log;
        IF v_log IS NOT NULL THEN
          UPDATE public.notification_events SET sent_at = p_now WHERE id = ANY (v_ids);
          log_id := v_log; user_id := u.id; slot := 'coach:' || to_char(v_local, 'YYYY-MM-DD"T"HH24:MI');
          kind := 'coach'; parts := v_parts; RETURN NEXT;
          v_count := v_count + 1;
        END IF;
        v_log := NULL;
      END IF;
    END IF;

    -- ── Montre à reconnecter ──
    IF v_count < 3 THEN
      SELECT array_agg(e.id), jsonb_build_object(
               'providers', coalesce(jsonb_agg(DISTINCT e.source), '[]'::jsonb))
        INTO v_ids, v_parts
        FROM public.notification_events e
       WHERE e.user_id = u.id AND e.kind = 'watch' AND e.sent_at IS NULL;
      IF v_ids IS NOT NULL THEN
        INSERT INTO public.notification_log (user_id, slot, kind, parts, sent_at)
        VALUES (u.id, 'watch:' || to_char(v_local, 'YYYY-MM-DD"T"HH24:MI'), 'watch', v_parts, p_now)
        ON CONFLICT ON CONSTRAINT notification_log_user_id_slot_key DO NOTHING
        RETURNING id INTO v_log;
        IF v_log IS NOT NULL THEN
          UPDATE public.notification_events SET sent_at = p_now WHERE id = ANY (v_ids);
          log_id := v_log; user_id := u.id; slot := 'watch:' || to_char(v_local, 'YYYY-MM-DD"T"HH24:MI');
          kind := 'watch'; parts := v_parts; RETURN NEXT;
          v_count := v_count + 1;
        END IF;
        v_log := NULL;
      END IF;
    END IF;

    -- ── 8 h : wellness + séances d'hier ──
    IF v_count < 3 AND v_minute BETWEEN 8 * 60 AND 11 * 60 - 1 THEN
      v_parts := jsonb_build_object(
        'wellness', u.st_wellness AND NOT EXISTS (
          SELECT 1 FROM public.wellness_entries w WHERE w.athlete_id = u.id AND w.day = v_today),
        'missed', CASE WHEN u.st_missed THEN (
          SELECT coalesce(jsonb_agg(x.name ORDER BY x.name), '[]'::jsonb) FROM (
            SELECT wl.session_name AS name FROM public.workout_logs wl
             WHERE wl.athlete_id = u.id AND wl.scheduled_date = v_today - 1
               AND wl.status IN ('planned', 'missed')
            UNION ALL
            SELECT coalesce(es.name, 'Séance énergie') FROM public.energy_session_assignments ea
              LEFT JOIN public.energy_sessions es ON es.id = ea.energy_session_id
             WHERE ea.athlete_id = u.id AND ea.scheduled_date = v_today - 1
               AND ea.status IN ('planned', 'missed')) x)
          ELSE '[]'::jsonb END);
      IF (v_parts->>'wellness')::boolean OR jsonb_array_length(v_parts->'missed') > 0 THEN
        INSERT INTO public.notification_log (user_id, slot, kind, parts, sent_at)
        VALUES (u.id, 'morning:' || v_today, 'morning', v_parts, p_now)
        ON CONFLICT ON CONSTRAINT notification_log_user_id_slot_key DO NOTHING
        RETURNING id INTO v_log;
        IF v_log IS NOT NULL THEN
          log_id := v_log; user_id := u.id; slot := 'morning:' || v_today;
          kind := 'morning'; parts := v_parts; RETURN NEXT;
          v_count := v_count + 1;
        END IF;
        v_log := NULL;
      END IF;
    END IF;

    -- ── 11 h : 2ᵉ rappel wellness ──
    IF v_count < 3 AND u.st_wellness AND v_minute BETWEEN 11 * 60 AND 14 * 60 - 1
       AND NOT EXISTS (SELECT 1 FROM public.wellness_entries w
                        WHERE w.athlete_id = u.id AND w.day = v_today) THEN
      INSERT INTO public.notification_log (user_id, slot, kind, parts, sent_at)
      VALUES (u.id, 'wellness2:' || v_today, 'wellness2', '{"wellness":true}'::jsonb, p_now)
      ON CONFLICT ON CONSTRAINT notification_log_user_id_slot_key DO NOTHING
      RETURNING id INTO v_log;
      IF v_log IS NOT NULL THEN
        log_id := v_log; user_id := u.id; slot := 'wellness2:' || v_today;
        kind := 'wellness2'; parts := '{"wellness":true}'::jsonb; RETURN NEXT;
        v_count := v_count + 1;
      END IF;
      v_log := NULL;
    END IF;

    -- ── 19 h : programme modifié + échéance demain ──
    IF v_count < 3 AND v_minute BETWEEN 19 * 60 AND 21 * 60 - 1 THEN
      SELECT array_agg(e.id) INTO v_ids FROM public.notification_events e
       WHERE e.user_id = u.id AND e.kind = 'program' AND e.sent_at IS NULL;
      v_parts := jsonb_build_object(
        'program', v_ids IS NOT NULL,
        'tomorrow', CASE WHEN u.st_upcoming THEN (
          SELECT coalesce(jsonb_agg(x ORDER BY x->>'kind', x->>'name'), '[]'::jsonb) FROM (
            SELECT jsonb_build_object('kind', 'competition', 'name', c.name) AS x
              FROM public.competitions c
             WHERE c.athlete_id = u.id AND c.date = v_today + 1 AND c.cancelled_at IS NULL
            UNION ALL
            SELECT jsonb_build_object('kind', 'test', 'name', t.title)
              FROM public.test_sessions t
             WHERE t.athlete_id = u.id AND t.date = v_today + 1 AND NOT coalesce(t.completed, false)) q)
          ELSE '[]'::jsonb END);
      IF (v_parts->>'program')::boolean OR jsonb_array_length(v_parts->'tomorrow') > 0 THEN
        INSERT INTO public.notification_log (user_id, slot, kind, parts, sent_at)
        VALUES (u.id, 'evening:' || v_today, 'evening', v_parts, p_now)
        ON CONFLICT ON CONSTRAINT notification_log_user_id_slot_key DO NOTHING
        RETURNING id INTO v_log;
        IF v_log IS NOT NULL THEN
          IF v_ids IS NOT NULL THEN
            UPDATE public.notification_events SET sent_at = p_now WHERE id = ANY (v_ids);
          END IF;
          log_id := v_log; user_id := u.id; slot := 'evening:' || v_today;
          kind := 'evening'; parts := v_parts; RETURN NEXT;
          v_count := v_count + 1;
        END IF;
        v_log := NULL;
      END IF;
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.notification_coach_nudge(p_athlete uuid, p_now timestamptz DEFAULT now())
RETURNS TABLE (log_id uuid, status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT public.is_coach_of(p_athlete) THEN
    RETURN QUERY SELECT NULL::uuid, 'forbidden'::text; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.notification_settings s WHERE s.user_id = p_athlete AND NOT s.wellness) THEN
    RETURN QUERY SELECT NULL::uuid, 'disabled'::text; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.push_subscriptions ps WHERE ps.user_id = p_athlete) THEN
    RETURN QUERY SELECT NULL::uuid, 'no_device'::text; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.notification_log l
              WHERE l.user_id = p_athlete AND l.kind = 'nudge' AND l.sent_at > p_now - interval '1 minute') THEN
    RETURN QUERY SELECT NULL::uuid, 'too_soon'::text; RETURN;
  END IF;
  INSERT INTO public.notification_log (user_id, slot, kind, sent_at)
  VALUES (p_athlete, 'nudge:' || to_char(p_now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS'), 'nudge', p_now)
  ON CONFLICT ON CONSTRAINT notification_log_user_id_slot_key DO NOTHING
  RETURNING id INTO v_id;
  RETURN QUERY SELECT v_id, CASE WHEN v_id IS NULL THEN 'too_soon' ELSE 'ok' END;
END;
$$;
REVOKE ALL ON FUNCTION public.notification_coach_nudge(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notification_coach_nudge(uuid, timestamptz) TO authenticated;
