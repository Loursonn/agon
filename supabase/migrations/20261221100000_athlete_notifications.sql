/*
  Notifications athlète (Web Push) — décisions d'Hugo du 2026-12-21.

  Ce qui part (heure de Paris, au plus 3 par jour, 0 si rien ne s'applique) :
    • 8 h    un seul message : wellness du jour pas rempli + séance(s) d'hier non saisie(s)
    • 11 h   2ᵉ rappel wellness, seulement s'il manque toujours
    • 19 h   un seul message : programme modifié par le coach + test / compétition demain
    • tout de suite : retour du coach (1 par heure au plus, rien entre 21 h et 7 h)
    • une fois : montre déconnectée (COROS / Garmin à reconnecter)

  Destinataires : rôles athlete et coach_athlete ayant activé les notifications
  sur au moins un appareil. Chaque type se coupe dans le Profil.

  Tables :
    push_subscriptions     un abonnement Web Push par appareil (clés de chiffrement
                           fournies par le navigateur — pas des secrets d'Agon, mais
                           jamais exportées ni montrées au coach)
    notification_settings  types coupés par l'athlète (ligne absente = tout activé)
    notification_events    faits à annoncer (retour coach, programme, montre),
                           écrits par des déclencheurs ; personne ne les lit en direct
    notification_log       ce qui a été envoyé : sert au plafond de 3 par jour et
                           empêche d'envoyer deux fois le même créneau

  Envoi : le cron (toutes les 15 min, 7 h-21 h Paris) appelle l'Edge Function
  `notifications-dispatch`, qui appelle `notification_claim_due()` : la fonction
  réserve atomiquement les créneaux dus (insert dans notification_log) et les
  renvoie ; la fonction chiffre et envoie, puis rend compte avec
  `notification_report()`. Deux appels simultanés ne peuvent pas réserver le même
  créneau (contrainte unique).

  RGPD : contenu des messages = libellés génériques (jamais de valeur de santé),
  tables supprimées avec le compte (cascade profiles), export dans dataExport.ts.
*/

-- ─────────────────────────────── Tables ───────────────────────────────

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint        text NOT NULL UNIQUE,
  p256dh          text NOT NULL,
  auth            text NOT NULL,
  platform        text NOT NULL DEFAULT 'other'
                  CHECK (platform IN ('ios', 'android', 'desktop', 'other')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz,
  failures        integer NOT NULL DEFAULT 0,
  CONSTRAINT push_subscriptions_endpoint_https CHECK (endpoint LIKE 'https://%')
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON public.push_subscriptions (user_id);

COMMENT ON TABLE public.push_subscriptions IS
  'Abonnements Web Push (un par appareil). Écrits par register_push_subscription / unregister_push_subscription ; lus par notifications-dispatch (service_role).';

CREATE TABLE IF NOT EXISTS public.notification_settings (
  user_id        uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  wellness       boolean NOT NULL DEFAULT true,
  coach_feedback boolean NOT NULL DEFAULT true,
  program        boolean NOT NULL DEFAULT true,
  missed_workout boolean NOT NULL DEFAULT true,
  watch          boolean NOT NULL DEFAULT true,
  upcoming       boolean NOT NULL DEFAULT true,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.notification_settings IS
  'Types de notification coupés par l''utilisateur. Ligne absente = tout activé.';

CREATE TABLE IF NOT EXISTS public.notification_events (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('coach_feedback', 'program', 'watch')),
  ref        text NOT NULL,
  source     text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at    timestamptz,
  UNIQUE (user_id, kind, ref)
);
CREATE INDEX IF NOT EXISTS notification_events_pending_idx
  ON public.notification_events (user_id, kind) WHERE sent_at IS NULL;

COMMENT ON TABLE public.notification_events IS
  'Faits à annoncer à l''athlète, écrits par déclencheurs. source = libellé court (prénom du coach, nom de la montre), jamais de contenu.';

CREATE TABLE IF NOT EXISTS public.notification_log (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  slot      text NOT NULL,
  kind      text NOT NULL CHECK (kind IN ('morning', 'wellness2', 'evening', 'coach', 'watch', 'test')),
  parts     jsonb NOT NULL DEFAULT '{}'::jsonb,
  sent_at   timestamptz NOT NULL DEFAULT now(),
  delivered integer,
  UNIQUE (user_id, slot)
);
CREATE INDEX IF NOT EXISTS notification_log_user_sent_idx ON public.notification_log (user_id, sent_at DESC);

COMMENT ON TABLE public.notification_log IS
  'Notifications envoyées (créneau réservé puis delivered = nb d''appareils atteints). Plafond 3/jour hors test. Purgé après 60 jours.';

-- ─────────────────────────────── RLS ───────────────────────────────

ALTER TABLE public.push_subscriptions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_events   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_log      ENABLE ROW LEVEL SECURITY;

-- Abonnements : l'utilisateur voit et retire les siens ; l'ajout passe par la RPC
-- (qui reprend un endpoint déjà connu, même s'il appartenait à un autre compte
-- sur le même téléphone).
DROP POLICY IF EXISTS push_subscriptions_select_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_select_own ON public.push_subscriptions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS push_subscriptions_delete_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_delete_own ON public.push_subscriptions
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notification_settings_select_own ON public.notification_settings;
CREATE POLICY notification_settings_select_own ON public.notification_settings
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS notification_settings_insert_own ON public.notification_settings;
CREATE POLICY notification_settings_insert_own ON public.notification_settings
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS notification_settings_update_own ON public.notification_settings;
CREATE POLICY notification_settings_update_own ON public.notification_settings
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- Journal : lecture de ses propres envois (export RGPD, « dernier envoi »).
DROP POLICY IF EXISTS notification_log_select_own ON public.notification_log;
CREATE POLICY notification_log_select_own ON public.notification_log
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- notification_events : aucune policy, seuls les déclencheurs (SECURITY DEFINER)
-- et service_role y touchent.

REVOKE ALL ON public.push_subscriptions, public.notification_settings,
              public.notification_events, public.notification_log FROM anon;
REVOKE INSERT, UPDATE ON public.push_subscriptions FROM authenticated;
REVOKE ALL ON public.notification_events FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.notification_log FROM authenticated;

-- ─────────────────────────────── Abonnement ───────────────────────────────

CREATE OR REPLACE FUNCTION public.register_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_platform text DEFAULT 'other')
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'non connecté' USING ERRCODE = '42501';
  END IF;
  IF p_endpoint IS NULL OR p_endpoint NOT LIKE 'https://%' OR length(p_endpoint) > 2000
     OR coalesce(p_p256dh, '') = '' OR coalesce(p_auth, '') = ''
     OR length(p_p256dh) > 200 OR length(p_auth) > 100 THEN
    RAISE EXCEPTION 'abonnement invalide' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.push_subscriptions AS s (user_id, endpoint, p256dh, auth, platform)
  VALUES (v_me, p_endpoint, p_p256dh, p_auth,
          CASE WHEN p_platform IN ('ios', 'android', 'desktop') THEN p_platform ELSE 'other' END)
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = v_me, p256dh = excluded.p256dh, auth = excluded.auth,
        platform = excluded.platform, last_seen_at = now(), failures = 0
  RETURNING id INTO v_id;

  -- Au plus 10 appareils : on retire les plus anciens au-delà.
  DELETE FROM public.push_subscriptions
   WHERE user_id = v_me
     AND id NOT IN (SELECT id FROM public.push_subscriptions
                     WHERE user_id = v_me ORDER BY last_seen_at DESC LIMIT 10);
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.unregister_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.push_subscriptions
   WHERE endpoint = p_endpoint AND user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.register_push_subscription(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_subscription(text, text, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.unregister_push_subscription(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unregister_push_subscription(text) TO authenticated;

-- ─────────────────────────────── Vue coach ───────────────────────────────

/*
  Nombre d'appareils abonnés par athlète, pour la cloche barrée de la liste
  et la ligne de la fiche. Ne renvoie que les athlètes que l'appelant coache
  (référent ou co-coach) ; rien sur les appareils eux-mêmes.
*/
CREATE OR REPLACE FUNCTION public.notification_status_for_athletes(p_athlete_ids uuid[])
RETURNS TABLE (athlete_id uuid, devices integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id, (SELECT count(*)::int FROM public.push_subscriptions s WHERE s.user_id = a.id)
    FROM unnest(coalesce(p_athlete_ids, '{}'::uuid[])) AS a(id)
   WHERE (SELECT public.i_am_coach()) AND public.is_coach_of(a.id);
$$;

REVOKE ALL ON FUNCTION public.notification_status_for_athletes(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notification_status_for_athletes(uuid[]) TO authenticated;

-- ─────────────────────────────── Déclencheurs ───────────────────────────────

/*
  Enregistre un fait à annoncer. Ignoré si l'auteur est l'athlète lui-même
  (il ne se notifie pas) ; pour les écritures sans utilisateur (Edge Functions,
  cron), seuls les événements « montre » passent.
*/
CREATE OR REPLACE FUNCTION public._notify_event(
  p_user uuid, p_kind text, p_ref text, p_source text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user IS NULL THEN RETURN; END IF;
  IF p_kind <> 'watch' AND (auth.uid() IS NULL OR auth.uid() = p_user) THEN RETURN; END IF;
  -- Pas d'abonnement, rien à préparer : la table reste vide pour les 9/10 des comptes.
  IF NOT EXISTS (SELECT 1 FROM public.push_subscriptions WHERE user_id = p_user) THEN RETURN; END IF;
  INSERT INTO public.notification_events (user_id, kind, ref, source)
  VALUES (p_user, p_kind, p_ref, left(p_source, 60))
  ON CONFLICT (user_id, kind, ref) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public._notify_event(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._notify_author_name()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(nullif(trim(first_name), ''), nullif(split_part(trim(full_name), ' ', 1), ''))
    FROM public.profiles WHERE id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public._notify_author_name() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._paris_today()
RETURNS date
LANGUAGE sql
STABLE
AS $$ SELECT (now() AT TIME ZONE 'Europe/Paris')::date; $$;

-- Retour de semaine : création ou commentaire modifié (non vide).
CREATE OR REPLACE FUNCTION public.tg_notify_weekly_retour()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF coalesce(trim(NEW.comment), '') <> ''
     AND (TG_OP = 'INSERT' OR NEW.comment IS DISTINCT FROM OLD.comment) THEN
    PERFORM public._notify_event(NEW.athlete_id, 'coach_feedback',
      'retour:' || NEW.id || ':' || md5(NEW.comment), public._notify_author_name());
  END IF;
  RETURN NULL;
END; $$;

-- Commentaire du coach sur un exercice d'une séance.
CREATE OR REPLACE FUNCTION public.tg_notify_exercise_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_athlete uuid;
BEGIN
  SELECT athlete_id INTO v_athlete FROM public.workout_logs WHERE id = NEW.workout_log_id;
  PERFORM public._notify_event(v_athlete, 'coach_feedback', 'exo:' || NEW.id,
    public._notify_author_name());
  RETURN NULL;
END; $$;

-- Commentaire sur un document de l'athlète (fiche, bilan…).
CREATE OR REPLACE FUNCTION public.tg_notify_doc_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.author_id <> NEW.athlete_id THEN
    PERFORM public._notify_event(NEW.athlete_id, 'coach_feedback', 'doc:' || NEW.id,
      public._notify_author_name());
  END IF;
  RETURN NULL;
END; $$;

-- Programme (asp:prog) réécrit par le coach : un seul événement par jour.
CREATE OR REPLACE FUNCTION public.tg_notify_program_blob()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.value IS DISTINCT FROM OLD.value THEN
    PERFORM public._notify_event(NEW.athlete_id, 'program',
      'program:' || public._paris_today(), public._notify_author_name());
  END IF;
  RETURN NULL;
END; $$;

-- Séances planifiées à venir ajoutées, déplacées ou retirées.
CREATE OR REPLACE FUNCTION public.tg_notify_planned_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := public._paris_today();
  v_row record;
BEGIN
  IF TG_OP = 'DELETE' THEN v_row := OLD; ELSE v_row := NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.scheduled_date IS NOT DISTINCT FROM OLD.scheduled_date THEN
    RETURN NULL;
  END IF;
  IF v_row.status = 'planned'
     AND (v_row.scheduled_date >= v_today
          OR (TG_OP = 'UPDATE' AND OLD.scheduled_date >= v_today)) THEN
    PERFORM public._notify_event(v_row.athlete_id, 'program',
      'program:' || v_today, public._notify_author_name());
  END IF;
  RETURN NULL;
END; $$;

-- Montre à reconnecter (écrit par les Edge Functions de synchro).
CREATE OR REPLACE FUNCTION public.tg_notify_watch()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'needs_reauth' AND OLD.status IS DISTINCT FROM 'needs_reauth' THEN
    PERFORM public._notify_event(NEW.athlete_id, 'watch',
      'watch:' || NEW.id || ':' || public._paris_today(), NEW.provider::text);
  END IF;
  RETURN NULL;
END; $$;

DO $do$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['tg_notify_weekly_retour', 'tg_notify_exercise_comment',
    'tg_notify_doc_comment', 'tg_notify_program_blob', 'tg_notify_planned_change', 'tg_notify_watch']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%I() FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END;
$do$;

DROP TRIGGER IF EXISTS notify_weekly_retour ON public.weekly_retours;
CREATE TRIGGER notify_weekly_retour
  AFTER INSERT OR UPDATE OF comment ON public.weekly_retours
  FOR EACH ROW EXECUTE FUNCTION public.tg_notify_weekly_retour();

DROP TRIGGER IF EXISTS notify_exercise_comment ON public.workout_exercise_comments;
CREATE TRIGGER notify_exercise_comment
  AFTER INSERT ON public.workout_exercise_comments
  FOR EACH ROW EXECUTE FUNCTION public.tg_notify_exercise_comment();

DROP TRIGGER IF EXISTS notify_doc_comment ON public.doc_comments;
CREATE TRIGGER notify_doc_comment
  AFTER INSERT ON public.doc_comments
  FOR EACH ROW EXECUTE FUNCTION public.tg_notify_doc_comment();

DROP TRIGGER IF EXISTS notify_program_blob ON public.app_data;
CREATE TRIGGER notify_program_blob
  AFTER INSERT OR UPDATE ON public.app_data
  FOR EACH ROW WHEN (NEW.key = 'asp:prog')
  EXECUTE FUNCTION public.tg_notify_program_blob();

DROP TRIGGER IF EXISTS notify_planned_workout ON public.workout_logs;
CREATE TRIGGER notify_planned_workout
  AFTER INSERT OR UPDATE OF scheduled_date OR DELETE ON public.workout_logs
  FOR EACH ROW EXECUTE FUNCTION public.tg_notify_planned_change();

DROP TRIGGER IF EXISTS notify_planned_energy ON public.energy_session_assignments;
CREATE TRIGGER notify_planned_energy
  AFTER INSERT OR UPDATE OF scheduled_date OR DELETE ON public.energy_session_assignments
  FOR EACH ROW EXECUTE FUNCTION public.tg_notify_planned_change();

DROP TRIGGER IF EXISTS notify_watch ON public.provider_connections;
CREATE TRIGGER notify_watch
  AFTER UPDATE OF status ON public.provider_connections
  FOR EACH ROW EXECUTE FUNCTION public.tg_notify_watch();

-- ─────────────────────────────── Calcul des envois ───────────────────────────────

/*
  Réserve et renvoie les notifications dues à p_now (service_role seulement).
  Une ligne par (utilisateur, créneau). parts = ce que le texte doit dire,
  composé côté TypeScript (composeNotification).

  Règles :
    - plafond 3 envois réussis (ou en cours) par jour de Paris, hors « test » ;
    - morning   08:00-10:59 : wellness manquant et/ou séances d'hier non saisies
    - wellness2 11:00-13:59 : wellness toujours manquant
    - evening   19:00-20:59 : programme modifié (événements < 36 h) et/ou test/compétition demain
    - coach     07:00-20:59 : retours non annoncés (< 36 h), pas d'autre envoi « coach » depuis 60 min
    - watch     07:00-20:59 : montre à reconnecter (une fois par événement)
  Les événements repris dans un envoi sont marqués envoyés ; ceux d'un type
  coupé ou trop anciens sont marqués aussi, pour ne jamais ressortir.
*/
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
     WHERE l.user_id = u.id AND l.kind <> 'test' AND l.sent_at >= v_day0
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

/*
  Compte rendu d'un envoi : nombre d'appareils atteints, abonnements expirés
  à retirer (404/410), échecs à compter. Un abonnement qui échoue 5 fois de
  suite est retiré.
*/
CREATE OR REPLACE FUNCTION public.notification_report(
  p_log_id uuid, p_delivered integer, p_ok_endpoints text[], p_gone_endpoints text[], p_failed_endpoints text[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.notification_log SET delivered = p_delivered WHERE id = p_log_id;
  UPDATE public.push_subscriptions SET last_success_at = now(), failures = 0
   WHERE endpoint = ANY (coalesce(p_ok_endpoints, '{}'));
  DELETE FROM public.push_subscriptions WHERE endpoint = ANY (coalesce(p_gone_endpoints, '{}'));
  UPDATE public.push_subscriptions SET failures = failures + 1
   WHERE endpoint = ANY (coalesce(p_failed_endpoints, '{}'));
  DELETE FROM public.push_subscriptions WHERE failures >= 5;
END;
$$;

/*
  Notification d'essai demandée par l'utilisateur depuis son Profil :
  1 par minute, 10 par jour. Renvoie l'id du journal, NULL si refusée.
*/
CREATE OR REPLACE FUNCTION public.notification_claim_test(p_user uuid, p_now timestamptz DEFAULT now())
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM public.notification_log
              WHERE user_id = p_user AND kind = 'test' AND sent_at > p_now - interval '1 minute')
     OR (SELECT count(*) FROM public.notification_log
          WHERE user_id = p_user AND kind = 'test' AND sent_at > p_now - interval '1 day') >= 10 THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.notification_log (user_id, slot, kind, sent_at)
  VALUES (p_user, 'test:' || to_char(p_now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS'), 'test', p_now)
  ON CONFLICT ON CONSTRAINT notification_log_user_id_slot_key DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_notification_log()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.notification_log WHERE sent_at < now() - interval '60 days';
  DELETE FROM public.notification_events WHERE created_at < now() - interval '60 days';
$$;

REVOKE ALL ON FUNCTION public.notification_claim_due(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notification_report(uuid, integer, text[], text[], text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notification_claim_test(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.purge_notification_log() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notification_claim_due(timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.notification_report(uuid, integer, text[], text[], text[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.notification_claim_test(uuid, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_notification_log() TO service_role;

-- ─────────────────────────────── Cron ───────────────────────────────

/*
  Toutes les 15 minutes ; n'appelle l'Edge Function qu'entre 7 h et 21 h
  (Paris) et seulement s'il existe au moins un appareil abonné : la nuit et
  tant que personne n'a activé, aucun appel ne part. Même schéma que
  trigger_coros_sync (secrets project_url / service_role_key dans le Vault).
*/
CREATE OR REPLACE FUNCTION public.trigger_notifications_dispatch()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net, vault, extensions
AS $$
DECLARE
  v_url  text;
  v_key  text;
  v_hour int := extract(hour FROM now() AT TIME ZONE 'Europe/Paris')::int;
BEGIN
  IF v_hour = 3 AND extract(minute FROM now())::int < 15 THEN
    PERFORM public.purge_notification_log();
  END IF;
  IF v_hour < 7 OR v_hour >= 21 THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.push_subscriptions) THEN RETURN; END IF;

  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'project_url';
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'service_role_key';
  IF v_url IS NULL OR v_key IS NULL THEN
    RAISE WARNING 'trigger_notifications_dispatch : secrets project_url / service_role_key absents du Vault — rien envoyé.';
    RETURN;
  END IF;

  PERFORM net.http_post(
    url     := v_url || '/functions/v1/notifications-dispatch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
EXCEPTION
  WHEN undefined_function THEN
    RAISE WARNING 'trigger_notifications_dispatch : net.http_post introuvable (pg_net non installé).';
  WHEN undefined_table THEN
    RAISE WARNING 'trigger_notifications_dispatch : Vault indisponible.';
END;
$$;

REVOKE ALL ON FUNCTION public.trigger_notifications_dispatch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trigger_notifications_dispatch() TO service_role;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notifications-dispatch') THEN
    PERFORM cron.unschedule('notifications-dispatch');
  END IF;
EXCEPTION
  WHEN invalid_schema_name    THEN NULL;
  WHEN undefined_table        THEN NULL;
  WHEN undefined_function     THEN NULL;
  WHEN insufficient_privilege THEN NULL;
END;
$do$;

DO $do$
BEGIN
  PERFORM cron.schedule('notifications-dispatch', '*/15 * * * *',
    'SELECT public.trigger_notifications_dispatch();');
EXCEPTION
  WHEN invalid_schema_name THEN
    RAISE WARNING 'pg_cron non disponible — activez l''extension puis ré-exécutez cette migration.';
  WHEN undefined_function THEN
    RAISE WARNING 'pg_cron non disponible (cron.schedule introuvable).';
  WHEN insufficient_privilege THEN
    RAISE WARNING 'Droits insuffisants pour planifier le job cron — à créer depuis le Dashboard Supabase.';
END;
$do$;
