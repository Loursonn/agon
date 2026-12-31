/*
  Rendez-vous, lot 4 : l'assistant du coach (API coach) lit les rendez-vous et
  dépose une proposition de rendez-vous. Conception : docs/API_COACH.md.

  L'API coach n'a pas de session : elle agit avec la clé de service, au nom du
  coach de la clé. Ces deux fonctions posent ce coach comme appelant et passent
  par les mêmes RPC que l'app (droits, historique, notifications, agenda). Elles
  ne sont ouvertes qu'à la clé de service.

  Annuler : retirer le code de l'API, puis
    DROP FUNCTION public.coach_api_appointment_propose(uuid, uuid, date, time, text, integer, text, text, text, text);
    DROP FUNCTION public.coach_api_appointment_cancel(uuid, uuid);
  et remettre la contrainte coach_api_drafts_kind_check sans 'rendez_vous'.
*/

ALTER TABLE public.coach_api_drafts DROP CONSTRAINT IF EXISTS coach_api_drafts_kind_check;
ALTER TABLE public.coach_api_drafts ADD CONSTRAINT coach_api_drafts_kind_check
  CHECK (kind IN ('axe', 'programme', 'planning', 'objectifs', 'semaine', 'plan', 'rendez_vous'));

/*
  Propose un rendez-vous au nom du coach. Jour et heure dans le fuseau donné.
  Refuse une heure déjà prise par un rendez-vous confirmé dans Agon : l'athlète
  ne pourrait pas l'accepter. L'agenda Google n'entre pas dans ce refus : la
  réponse part à un assistant, qui ne doit rien en apprendre.
*/
CREATE OR REPLACE FUNCTION public.coach_api_appointment_propose(
  p_coach uuid, p_athlete uuid, p_day date, p_time time, p_timezone text, p_minutes integer,
  p_title text, p_video_mode text, p_video_url text DEFAULT NULL, p_note text DEFAULT NULL)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a        public.appointments;
  v_claims text := current_setting('request.jwt.claims', true);
  v_sub    text := current_setting('request.jwt.claim.sub', true);
  v_start  timestamptz := (p_day + p_time) AT TIME ZONE public._valid_timezone(p_timezone);
BEGIN
  PERFORM public._appointment_lock(p_coach);
  IF EXISTS (SELECT 1 FROM public.appointments x
              WHERE x.coach_id = p_coach AND x.status = 'confirme'
                AND x.starts_at < v_start + make_interval(mins => p_minutes) AND x.ends_at > v_start) THEN
    RAISE EXCEPTION 'Ce créneau n''est plus libre' USING ERRCODE = 'RDV01';
  END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_coach, 'role', 'authenticated')::text, true),
          set_config('request.jwt.claim.sub', p_coach::text, true);
  a := public.appointment_propose(p_athlete, v_start, p_minutes, p_title, p_timezone, p_video_mode, p_video_url, p_note, false);
  PERFORM set_config('request.jwt.claims', coalesce(v_claims, ''), true),
          set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
  RETURN a;
END;
$$;

/* Annule un rendez-vous au nom du coach. */
CREATE OR REPLACE FUNCTION public.coach_api_appointment_cancel(p_coach uuid, p_id uuid)
RETURNS public.appointments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a        public.appointments;
  v_claims text := current_setting('request.jwt.claims', true);
  v_sub    text := current_setting('request.jwt.claim.sub', true);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.appointments WHERE id = p_id AND coach_id = p_coach) THEN
    RAISE EXCEPTION 'Rendez-vous introuvable' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_coach, 'role', 'authenticated')::text, true),
          set_config('request.jwt.claim.sub', p_coach::text, true);
  a := public.appointment_cancel(p_id);
  PERFORM set_config('request.jwt.claims', coalesce(v_claims, ''), true),
          set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
  RETURN a;
END;
$$;

REVOKE ALL ON FUNCTION public.coach_api_appointment_propose(uuid, uuid, date, time, text, integer, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.coach_api_appointment_cancel(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.coach_api_appointment_propose(uuid, uuid, date, time, text, integer, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.coach_api_appointment_cancel(uuid, uuid) TO service_role;

/* Contrôle après application : 2 fonctions, aucune ouverte à un compte connecté.
SELECT p.proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS ouverte
  FROM pg_proc p WHERE p.proname LIKE 'coach_api_appointment_%';
*/
