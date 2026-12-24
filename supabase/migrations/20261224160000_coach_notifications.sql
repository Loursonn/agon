/*
  Notifications du coach (décisions d'Hugo, 2026-12-24).

  Ce qui part vers le coach référent et les co-coachs (heure de Paris, 7 h-21 h) :
    • au passage suivant du cron (15 min au plus) : un athlète a activé ses
      notifications ; un athlète a signalé une douleur ou une blessure ;
    • au plus 1 message par heure : mot laissé sur une séance, weekly review
      envoyée (ils partent aussi avec un des deux premiers) ;
    • 8 h : un seul message, les athlètes sans réponse sur leur séance d'hier.
  Chaque type se coupe dans les Paramètres du coach.

  Confidentialité : le message ne dit jamais « douleur » (la politique promet
  des messages sans donnée de santé) ; notification_log ne garde que des
  nombres, jamais le nom d'un athlète. notification_events reste fermée à tous
  les clients ; `about` efface les lignes avec le compte de l'athlète.

  Un déclencheur en échec n'empêche jamais l'athlète d'enregistrer sa séance.

  À appliquer AVANT de déployer notifications-dispatch et le client.
  Tests : supabase/tests/coach_notifications.sql.
*/

-- ─────────────────────────────── Tables ───────────────────────────────

ALTER TABLE public.notification_settings
  ADD COLUMN IF NOT EXISTS athlete_activated boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS athlete_alert     boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS athlete_comment   boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS athlete_review    boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS athlete_missed    boolean NOT NULL DEFAULT true;

ALTER TABLE public.notification_events
  ADD COLUMN IF NOT EXISTS about uuid REFERENCES public.profiles(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS notification_events_about_idx
  ON public.notification_events (about) WHERE about IS NOT NULL;
COMMENT ON COLUMN public.notification_events.about IS
  'Athlète concerné, pour une notification destinée à son coach.';

ALTER TABLE public.notification_events DROP CONSTRAINT IF EXISTS notification_events_kind_check;
ALTER TABLE public.notification_events ADD CONSTRAINT notification_events_kind_check
  CHECK (kind IN ('coach_feedback', 'program', 'watch',
                  'athlete_activated', 'athlete_alert', 'athlete_comment', 'athlete_review'));

ALTER TABLE public.notification_log DROP CONSTRAINT IF EXISTS notification_log_kind_check;
ALTER TABLE public.notification_log ADD CONSTRAINT notification_log_kind_check
  CHECK (kind IN ('morning', 'wellness2', 'evening', 'coach', 'watch', 'test', 'nudge', 'team', 'team_morning'));

-- ─────────────────────────────── Faits ───────────────────────────────

-- Coach référent et co-coachs d'un athlète, sans l'athlète lui-même (autocoaché)
-- ni le coach qui a masqué cet athlète de sa liste.
CREATE OR REPLACE FUNCTION public._coaches_of(p_athlete uuid)
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT coach_id FROM public.profiles WHERE id = p_athlete AND coach_id IS NOT NULL AND coach_id <> p_athlete AND NOT coach_hidden
  UNION
  SELECT co_coach_id FROM public.athlete_co_coaches WHERE athlete_id = p_athlete AND co_coach_id <> p_athlete AND NOT hidden;
$$;

/*
  Annonce un fait de l'athlète à ses coachs. Seulement si c'est l'athlète qui
  écrit. Sans appareil côté coach, rien n'est préparé, sauf l'activation : le
  coach qui active plus tard apprend alors qui l'a déjà fait.
*/
CREATE OR REPLACE FUNCTION public._notify_coaches(p_athlete uuid, p_kind text, p_ref text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_athlete IS NULL OR auth.uid() IS DISTINCT FROM p_athlete THEN RETURN; END IF;
  INSERT INTO public.notification_events (user_id, kind, ref, about)
  SELECT c, p_kind, p_ref, p_athlete
    FROM public._coaches_of(p_athlete) AS c
   WHERE p_kind = 'athlete_activated'
      OR EXISTS (SELECT 1 FROM public.push_subscriptions s WHERE s.user_id = c)
  ON CONFLICT (user_id, kind, ref) DO NOTHING;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '_notify_coaches : %', SQLERRM;
END;
$$;

-- Premier appareil de l'athlète.
CREATE OR REPLACE FUNCTION public.tg_notify_coach_activated()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR NEW.user_id IS DISTINCT FROM OLD.user_id)
     AND NOT EXISTS (SELECT 1 FROM public.push_subscriptions s WHERE s.user_id = NEW.user_id AND s.id <> NEW.id) THEN
    PERFORM public._notify_coaches(NEW.user_id, 'athlete_activated', 'activated:' || NEW.user_id);
  END IF;
  RETURN NULL;
END; $$;

-- Blessure en cours déclarée, ou douleur de séance sur une blessure connue :
-- une annonce par blessure et par jour.
CREATE OR REPLACE FUNCTION public.tg_notify_coach_injury()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._notify_coaches(NEW.athlete_id, 'athlete_alert', 'alert:' || NEW.id || ':' || public._paris_today());
  RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.tg_notify_coach_followup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._notify_coaches(NEW.athlete_id, 'athlete_alert', 'alert:' || NEW.entry_id || ':' || public._paris_today());
  RETURN NULL;
END; $$;

-- Mot de l'athlète sur une séance terminée : une annonce par séance.
CREATE OR REPLACE FUNCTION public._workout_has_comment(p_mods jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT coalesce(btrim(p_mods ->> 'sessionComment'), '') <> ''
      OR EXISTS (SELECT 1 FROM jsonb_each_text(
           CASE WHEN jsonb_typeof(p_mods -> 'exerciceComments') = 'object'
                THEN p_mods -> 'exerciceComments' ELSE '{}'::jsonb END) c
         WHERE coalesce(btrim(c.value), '') <> '');
$$;

CREATE OR REPLACE FUNCTION public.tg_notify_coach_workout_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public._workout_has_comment(NEW.athlete_modifications) THEN
    PERFORM public._notify_coaches(NEW.athlete_id, 'athlete_comment', 'workout:' || NEW.id);
  END IF;
  RETURN NULL;
END; $$;

-- `notes` : texte libre, ou ancien journal d'étapes JSON (src/lib/energy/energyComment.ts).
CREATE OR REPLACE FUNCTION public.tg_notify_coach_energy_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_text text := NEW.notes;
BEGIN
  IF v_text IS JSON OBJECT THEN v_text := v_text::jsonb ->> 'session_comment'; END IF;
  IF coalesce(btrim(v_text), '') <> '' THEN
    PERFORM public._notify_coaches(NEW.athlete_id, 'athlete_comment', 'energy:' || NEW.id);
  END IF;
  RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.tg_notify_coach_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._notify_coaches(NEW.athlete_id, 'athlete_review', 'review:' || NEW.id);
  RETURN NULL;
END; $$;

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['_coaches_of(uuid)', '_notify_coaches(uuid, text, text)', '_workout_has_comment(jsonb)',
    'tg_notify_coach_activated()', 'tg_notify_coach_injury()', 'tg_notify_coach_followup()',
    'tg_notify_coach_workout_comment()', 'tg_notify_coach_energy_comment()', 'tg_notify_coach_review()']
  LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon, authenticated';
  END LOOP;
END;
$do$;

DROP TRIGGER IF EXISTS notify_coach_activated ON public.push_subscriptions;
CREATE TRIGGER notify_coach_activated
  AFTER INSERT OR UPDATE OF user_id ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.tg_notify_coach_activated();

DROP TRIGGER IF EXISTS notify_coach_injury ON public.medical_entries;
CREATE TRIGGER notify_coach_injury
  AFTER INSERT ON public.medical_entries
  FOR EACH ROW WHEN (NEW.status = 'en_cours')
  EXECUTE FUNCTION public.tg_notify_coach_injury();

DROP TRIGGER IF EXISTS notify_coach_followup ON public.injury_followups;
CREATE TRIGGER notify_coach_followup
  AFTER INSERT ON public.injury_followups
  FOR EACH ROW WHEN (NEW.pain_level > 0)
  EXECUTE FUNCTION public.tg_notify_coach_followup();

-- Séance terminée seulement : la saisie en cours (une écriture par série) n'appelle rien.
DROP TRIGGER IF EXISTS notify_coach_workout_comment ON public.workout_logs;
CREATE TRIGGER notify_coach_workout_comment
  AFTER INSERT OR UPDATE OF status, athlete_modifications ON public.workout_logs
  FOR EACH ROW WHEN (NEW.status = 'completed')
  EXECUTE FUNCTION public.tg_notify_coach_workout_comment();

DROP TRIGGER IF EXISTS notify_coach_energy_comment ON public.energy_session_assignments;
CREATE TRIGGER notify_coach_energy_comment
  AFTER INSERT OR UPDATE OF status, notes ON public.energy_session_assignments
  FOR EACH ROW WHEN (NEW.status = 'completed' AND NEW.notes IS NOT NULL)
  EXECUTE FUNCTION public.tg_notify_coach_energy_comment();

DROP TRIGGER IF EXISTS notify_coach_review ON public.weekly_reviews;
CREATE TRIGGER notify_coach_review
  AFTER UPDATE OF status ON public.weekly_reviews
  FOR EACH ROW WHEN (NEW.status = 'submitted' AND OLD.status IS DISTINCT FROM 'submitted')
  EXECUTE FUNCTION public.tg_notify_coach_review();

-- ─────────────────────── Envois de l'athlète (inchangés) ───────────────────────

-- Deux différences avec 20261221140000 : les messages « coach » ne comptent pas
-- dans le plafond de 3 par jour d'un coach-athlète, et la clôture des vieux
-- événements ne touche que ceux de l'athlète.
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

-- ─────────────────────────────── Envois du coach ───────────────────────────────

/*
  Réserve et renvoie les notifications dues aux coachs (service_role seulement).
  parts.items = [{kind, name, athlete}] pour composer le texte ; notification_log
  n'en garde que le nombre par type.
*/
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
           jsonb_agg(jsonb_build_object('kind', e.kind, 'athlete', e.about,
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
      SELECT jsonb_agg(jsonb_build_object('kind', 'athlete_missed', 'athlete', x.id, 'name', x.name) ORDER BY x.name)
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

REVOKE ALL ON FUNCTION public.notification_claim_due_team(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notification_claim_due_team(timestamptz) TO service_role;
