-- Notifications : le clic ouvre l'élément concerné (demande d'Hugo, 30/12/2026).
--
-- notification_events.ref dit déjà de quoi parle l'annonce, mais n'arrivait pas
-- jusqu'au message. Les deux fonctions de réservation renvoient maintenant une
-- cible (`target`) : { type, id, day }. Aucun texte ni donnée de santé en plus.
--
-- Rejouable, aucune table modifiée. Compatible avec l'Edge Function et le client
-- déjà en ligne : `target` y est ignoré.
-- Ordre : cette migration, le client, puis `notifications-dispatch`.

/*
  Référence d'une annonce → cible à ouvrir. NULL si la référence est inconnue ou
  si l'élément a été supprimé : le message ouvre alors la page générale.
    alert:<blessure>:<jour>   workout:<séance>   energy:<séance>   review:<bilan>
    retour:<retour>:<md5>     exo:<commentaire>  doc:<commentaire>
*/
CREATE OR REPLACE FUNCTION public._notification_target(p_ref text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type text := split_part(p_ref, ':', 1);
  v_id   uuid;
  v_out  jsonb;
BEGIN
  BEGIN
    v_id := split_part(p_ref, ':', 2)::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN NULL;
  END;
  CASE v_type
    WHEN 'alert' THEN
      SELECT jsonb_build_object('type', 'injury', 'id', m.id) INTO v_out
        FROM public.medical_entries m WHERE m.id = v_id;
    WHEN 'workout' THEN
      SELECT jsonb_build_object('type', 'workout', 'id', w.id, 'day', w.scheduled_date) INTO v_out
        FROM public.workout_logs w WHERE w.id = v_id;
    WHEN 'energy' THEN
      SELECT jsonb_build_object('type', 'energy', 'id', g.id, 'day', g.scheduled_date) INTO v_out
        FROM public.energy_session_assignments g WHERE g.id = v_id;
    WHEN 'review' THEN
      SELECT jsonb_build_object('type', 'review', 'id', r.id, 'day', r.week_start) INTO v_out
        FROM public.weekly_reviews r WHERE r.id = v_id;
    WHEN 'retour' THEN
      SELECT jsonb_build_object('type', 'retour', 'id', t.id, 'day', t.week_start) INTO v_out
        FROM public.weekly_retours t WHERE t.id = v_id;
    WHEN 'exo' THEN
      SELECT jsonb_build_object('type', 'workout', 'id', c.workout_log_id) INTO v_out
        FROM public.workout_exercise_comments c WHERE c.id = v_id;
    WHEN 'doc' THEN
      SELECT jsonb_build_object('type', 'doc', 'id', d.doc_id) INTO v_out
        FROM public.doc_comments d WHERE d.id = v_id;
    ELSE
      RETURN NULL;
  END CASE;
  RETURN v_out;
END;
$$;

REVOKE ALL ON FUNCTION public._notification_target(text) FROM PUBLIC, anon, authenticated;

-- Envois de l'athlète : + `target` (retour du coach, séance d'hier).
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
     AND e.kind IN ('coach_feedback', 'program', 'watch')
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
     WHERE l.user_id = u.id AND l.kind NOT IN ('test', 'nudge', 'team', 'team_morning') AND l.sent_at >= v_day0
       AND coalesce(l.delivered, 1) > 0;

    -- ── Retour du coach ──
    IF v_count < 3 AND NOT EXISTS (
         SELECT 1 FROM public.notification_log l
          WHERE l.user_id = u.id AND l.kind = 'coach' AND l.sent_at > p_now - interval '60 minutes') THEN
      SELECT array_agg(e.id), jsonb_build_object(
               'count', count(*),
               'authors', coalesce(jsonb_agg(DISTINCT e.source) FILTER (WHERE e.source IS NOT NULL), '[]'::jsonb),
               'target', CASE WHEN count(*) = 1 THEN public._notification_target(min(e.ref)) END)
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
          ELSE '[]'::jsonb END,
        -- Une seule séance de muscu en attente : le clic l'ouvre.
        'target', CASE WHEN u.st_missed AND 1 = (
          SELECT count(*) FROM (
            SELECT wl.id FROM public.workout_logs wl
             WHERE wl.athlete_id = u.id AND wl.scheduled_date = v_today - 1 AND wl.status IN ('planned', 'missed')
            UNION ALL
            SELECT ea.id FROM public.energy_session_assignments ea
             WHERE ea.athlete_id = u.id AND ea.scheduled_date = v_today - 1 AND ea.status IN ('planned', 'missed')) y) THEN (
          SELECT jsonb_build_object('type', 'workout', 'id', wl.id) FROM public.workout_logs wl
           WHERE wl.athlete_id = u.id AND wl.scheduled_date = v_today - 1 AND wl.status IN ('planned', 'missed')) END);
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

-- Envois du coach : + `target` par fait.
CREATE OR REPLACE FUNCTION public.notification_claim_due_team(p_now timestamptz DEFAULT now())
RETURNS TABLE (log_id uuid, user_id uuid, slot text, kind text, parts jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_local  timestamp := p_now AT TIME ZONE 'Europe/Paris';
  v_today  date := v_local::date;
  v_minute int := extract(hour FROM v_local)::int * 60 + extract(minute FROM v_local)::int;
  u        record;
  v_ids    uuid[];
  v_items  jsonb;
  v_urgent boolean;
  v_slot   text;
  v_log    uuid;
BEGIN
  -- Type coupé, fait périmé (l'activation attend le coach), ou coach qui ne suit plus l'athlète.
  UPDATE public.notification_events e SET sent_at = p_now
   WHERE e.sent_at IS NULL AND e.about IS NOT NULL
     AND ((e.kind <> 'athlete_activated' AND e.created_at < p_now - interval '36 hours')
          OR NOT EXISTS (SELECT 1 FROM public._coaches_of(e.about) c WHERE c = e.user_id)
          OR EXISTS (SELECT 1 FROM public.notification_settings s
                      WHERE s.user_id = e.user_id
                        AND ((e.kind = 'athlete_activated' AND NOT s.athlete_activated)
                          OR (e.kind = 'athlete_alert' AND NOT s.athlete_alert)
                          OR (e.kind = 'athlete_comment' AND NOT s.athlete_comment)
                          OR (e.kind = 'athlete_review' AND NOT s.athlete_review))));

  IF v_minute < 7 * 60 OR v_minute >= 21 * 60 THEN
    RETURN;
  END IF;

  FOR u IN
    SELECT DISTINCT ps.user_id AS id, coalesce(s.athlete_missed, true) AS st_missed
      FROM public.push_subscriptions ps
      LEFT JOIN public.notification_settings s ON s.user_id = ps.user_id
  LOOP
    -- ── Faits du jour ──
    SELECT array_agg(e.id),
           bool_or(e.kind IN ('athlete_activated', 'athlete_alert')),
           jsonb_agg(jsonb_build_object('kind', e.kind, 'athlete', e.about, 'target', public._notification_target(e.ref),
             'name', coalesce(nullif(btrim(p.first_name), ''), nullif(split_part(btrim(p.full_name), ' ', 1), '')))
             ORDER BY e.created_at)
      INTO v_ids, v_urgent, v_items
      FROM public.notification_events e
      JOIN public.profiles p ON p.id = e.about
     WHERE e.user_id = u.id AND e.sent_at IS NULL;

    IF v_ids IS NOT NULL AND (v_urgent OR NOT EXISTS (
         SELECT 1 FROM public.notification_log l
          WHERE l.user_id = u.id AND l.kind = 'team' AND l.sent_at > p_now - interval '60 minutes')) THEN
      v_slot := 'team:' || to_char(v_local, 'YYYY-MM-DD"T"HH24:MI');
      INSERT INTO public.notification_log (user_id, slot, kind, parts, sent_at)
      VALUES (u.id, v_slot, 'team', jsonb_build_object('count', jsonb_array_length(v_items)), p_now)
      ON CONFLICT ON CONSTRAINT notification_log_user_id_slot_key DO NOTHING
      RETURNING id INTO v_log;
      IF v_log IS NOT NULL THEN
        UPDATE public.notification_events SET sent_at = p_now WHERE id = ANY (v_ids);
        log_id := v_log; user_id := u.id; slot := v_slot; kind := 'team';
        parts := jsonb_build_object('items', v_items, 'at', to_char(v_local, 'MMDDHH24MI'));
        RETURN NEXT;
      END IF;
      v_log := NULL;
    END IF;

    -- ── 8 h : séances d'hier sans aucune réponse ──
    -- Une séance commencée, notée, rattachée à la montre ou un jour d'indisponibilité n'y est pas.
    IF u.st_missed AND v_minute BETWEEN 8 * 60 AND 11 * 60 - 1
       AND NOT EXISTS (SELECT 1 FROM public.notification_log l
                        WHERE l.user_id = u.id AND l.slot = 'team_morning:' || v_today) THEN
      SELECT jsonb_agg(jsonb_build_object('kind', 'athlete_missed', 'athlete', x.id, 'name', x.name,
               'target', jsonb_build_object('type', 'day', 'day', v_today - 1)) ORDER BY x.name)
        INTO v_items
        FROM (
          SELECT a.id, coalesce(nullif(btrim(a.first_name), ''), nullif(split_part(btrim(a.full_name), ' ', 1), '')) AS name
            FROM public.profiles a
           WHERE a.id <> u.id
             AND ((a.coach_id = u.id AND NOT a.coach_hidden)
                  OR EXISTS (SELECT 1 FROM public.athlete_co_coaches cc
                              WHERE cc.athlete_id = a.id AND cc.co_coach_id = u.id AND NOT cc.hidden))
             AND NOT EXISTS (SELECT 1 FROM public.athlete_life_events le
                              WHERE le.athlete_id = a.id AND le.unavailable
                                AND v_today - 1 BETWEEN le.date_start AND coalesce(le.date_end, le.date_start))
             AND (EXISTS (
                    SELECT 1 FROM public.workout_logs w
                     WHERE w.athlete_id = a.id AND w.scheduled_date = v_today - 1
                       AND w.status IN ('planned', 'missed') AND w.rpe_score IS NULL AND NOT w.added_by_athlete
                       AND coalesce(w.sets_done, 0) = 0 AND NOT coalesce(w.has_entries, false)
                       AND NOT EXISTS (SELECT 1 FROM public.activity_plan_links k
                                        WHERE k.planned_kind = 'workout' AND k.planned_id = w.id AND k.status <> 'rejected'))
               OR EXISTS (
                    SELECT 1 FROM public.energy_session_assignments g
                     WHERE g.athlete_id = a.id AND g.scheduled_date = v_today - 1
                       AND g.status IN ('planned', 'missed') AND g.rpe_score IS NULL
                       AND NOT EXISTS (SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(g.block_logs) = 'object'
                                                                    THEN g.block_logs ELSE '{}'::jsonb END) b
                                        WHERE b.value ->> 'done' = 'true')
                       AND NOT EXISTS (SELECT 1 FROM public.activity_plan_links k
                                        WHERE k.planned_kind = 'energy' AND k.planned_id = g.id AND k.status <> 'rejected')))
        ) x;
      IF v_items IS NOT NULL THEN
        v_slot := 'team_morning:' || v_today;
        INSERT INTO public.notification_log (user_id, slot, kind, parts, sent_at)
        VALUES (u.id, v_slot, 'team_morning', jsonb_build_object('count', jsonb_array_length(v_items)), p_now)
        ON CONFLICT ON CONSTRAINT notification_log_user_id_slot_key DO NOTHING
        RETURNING id INTO v_log;
        IF v_log IS NOT NULL THEN
          log_id := v_log; user_id := u.id; slot := v_slot; kind := 'team_morning';
          parts := jsonb_build_object('items', v_items);
          RETURN NEXT;
        END IF;
        v_log := NULL;
      END IF;
    END IF;
  END LOOP;
END;
$$;
