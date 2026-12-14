-- Profil de vitesse critique rempli par les tests de course (décisions d'Hugo, 2026-12-14).
--
-- - Un effort de VC est un test séparé : « Course 3 min » (nouveau), « Course 6 min »,
--   « Course 12 min », « Demi-Cooper » (6 min) ; le coach peut créer d'autres durées
--   dans sa banque (`test_definitions.cs_effort_s`, durée en secondes).
-- - Entrent dans le calcul, par défaut, le plus récent effort de chaque durée ; le
--   coach coche ou décoche ensuite n'importe quel effort (`athlete_test_results.cs_included`,
--   null = règle par défaut), RPC `set_cs_effort_included`.
-- - Dès deux durées différentes : références VC, « Facteur d'endurance » et
--   « Vitesse seuil 1 » écrites seules (notes = 'profil VC'), allures recalculées.
-- - Le 6 min donne aussi la VMA (distance ÷ 100, comme le Demi-Cooper).
--
-- Même calcul en TypeScript : supabase/functions/_shared/domain/csProfile.ts.
-- Additif : le client de prod (main) n'en sait rien ; le déclencheur remplit déjà
-- les références quand un athlète saisit un 6 / 12 min HYROX.

-- ── Colonnes ────────────────────────────────────────────────────────────────

ALTER TABLE public.test_definitions
  ADD COLUMN IF NOT EXISTS cs_effort_s integer;
DO $$ BEGIN
  ALTER TABLE public.test_definitions
    ADD CONSTRAINT test_definitions_cs_effort_s_check CHECK (cs_effort_s IS NULL OR cs_effort_s BETWEEN 60 AND 3600);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
COMMENT ON COLUMN public.test_definitions.cs_effort_s IS
  'Effort maximal de course de cette durée (s) : entre dans le profil de vitesse critique.';

ALTER TABLE public.athlete_test_results
  ADD COLUMN IF NOT EXISTS cs_included boolean;
COMMENT ON COLUMN public.athlete_test_results.cs_included IS
  'Profil VC : choix du coach (true / false) ; null = le plus récent effort de sa durée.';

-- ── Banque commune ──────────────────────────────────────────────────────────

INSERT INTO public.test_definitions (id, name, kind, created_by, is_global, description, protocol, category, fill_mode, cs_effort_s)
VALUES (
  '00000000-0000-0000-0000-0000000000e6', 'Course 3 min', 'preset', NULL, true,
  'Distance maximale en 3 min : point court de la vitesse critique.',
  '{"text": "Échauffement 20 min. 3 min à fond sur parcours plat mesuré (piste idéale). Noter la distance (ou l''allure moyenne), la FC moyenne et la FC max."}'::jsonb,
  'endurance', 'self', 180
)
ON CONFLICT (id) DO UPDATE SET cs_effort_s = 180;

INSERT INTO public.test_variables (id, test_definition_id, key, label, unit, value_type, better_when)
VALUES
  ('5e3c0a51-7c1e-4f0e-9a3e-1b7c0e6a3001', '00000000-0000-0000-0000-0000000000e6', 'distance_m', 'Distance', 'm', 'number', 'higher'),
  ('5e3c0a51-7c1e-4f0e-9a3e-1b7c0e6a3002', '00000000-0000-0000-0000-0000000000e6', 'hr_avg', 'FC moyenne', 'bpm', 'number', 'higher'),
  ('5e3c0a51-7c1e-4f0e-9a3e-1b7c0e6a3003', '00000000-0000-0000-0000-0000000000e6', 'hr_max', 'FC max', 'bpm', 'number', 'higher')
ON CONFLICT (id) DO NOTHING;

UPDATE public.test_definitions SET cs_effort_s = 360 WHERE id IN ('00000000-0000-0000-0000-0000000000d9', '00000000-0000-0000-0000-0000000000a2');
UPDATE public.test_definitions SET cs_effort_s = 720 WHERE id = '00000000-0000-0000-0000-0000000000d3';

-- Le 6 min donne la VMA (distance ÷ 100), comme le Demi-Cooper.
UPDATE public.test_variables
   SET extrap_metric = 'VMA', extrap_op = 'div', extrap_factor = 100
 WHERE id = '0c900932-84a2-4f1b-b1ad-3e1310515108' AND extrap_metric IS NULL;

-- ── Calcul ──────────────────────────────────────────────────────────────────

-- Efforts de VC d'un athlète : résultat, jour, durée, distance, choix du coach, retenu ou non.
-- Interne (sans contrôle d'accès) : lue par le calcul ; l'écran passe par `cs_efforts`.
CREATE OR REPLACE FUNCTION public._cs_efforts(p_athlete uuid)
RETURNS TABLE (result_id uuid, performed_at date, created_at timestamptz, duration_s integer, distance_m numeric, cs_included boolean, used boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH e AS (
    SELECT r.id, r.performed_at, r.created_at, d.cs_effort_s, r.cs_included,
           (SELECT atv.value FROM public.athlete_test_values atv
              JOIN public.test_variables tv ON tv.id = atv.variable_id
             WHERE atv.result_id = r.id AND tv.unit = 'm' AND tv.key IN ('distance_m', 'distance')
             ORDER BY tv.key LIMIT 1) AS distance_m
      FROM public.athlete_test_results r
      JOIN public.test_definitions d ON d.id = r.test_definition_id
     WHERE r.athlete_id = p_athlete AND d.cs_effort_s IS NOT NULL
  ), v AS (
    SELECT e.*, row_number() OVER (PARTITION BY e.cs_effort_s ORDER BY e.performed_at DESC, e.created_at DESC) AS rn
      FROM e WHERE e.distance_m > 0
  )
  SELECT v.id, v.performed_at, v.created_at, v.cs_effort_s, v.distance_m, v.cs_included,
         coalesce(v.cs_included, v.rn = 1)
    FROM v;
$$;
REVOKE ALL ON FUNCTION public._cs_efforts(uuid) FROM PUBLIC, anon, authenticated;

-- Lecture pour l'écran : l'athlète lui-même ou son coach (référent ou co-coach).
CREATE OR REPLACE FUNCTION public.cs_efforts(p_athlete uuid)
RETURNS TABLE (result_id uuid, performed_at date, created_at timestamptz, duration_s integer, distance_m numeric, cs_included boolean, used boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT * FROM public._cs_efforts(p_athlete)
   WHERE p_athlete = (SELECT auth.uid())
      OR ((SELECT public.i_am_coach()) AND public.is_coach_of(p_athlete));
$$;
REVOKE ALL ON FUNCTION public.cs_efforts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cs_efforts(uuid) TO authenticated;

-- Écrit une référence du profil VC : met à jour celle du même jour déjà écrite par le
-- profil, sinon la remplace — sauf si une référence plus récente a été saisie à la main.
CREATE OR REPLACE FUNCTION public.cs_profile_write_ref(p_athlete uuid, p_metric text, p_value numeric, p_unit text, p_day date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  -- Une référence plus récente saisie à la main l'emporte (une écrite par le profil, non :
  -- le coach a pu écarter l'effort le plus récent).
  IF EXISTS (SELECT 1 FROM public.performance_logs WHERE athlete_id = p_athlete AND metric_name = p_metric
              AND is_active_reference AND date > p_day AND coalesce(notes, '') <> 'profil VC') THEN
    RETURN;
  END IF;
  SELECT id INTO v_id FROM public.performance_logs
   WHERE athlete_id = p_athlete AND metric_name = p_metric AND is_active_reference
     AND date = p_day AND notes = 'profil VC' LIMIT 1;
  IF v_id IS NOT NULL THEN
    UPDATE public.performance_logs SET value = p_value WHERE id = v_id;
    RETURN;
  END IF;
  UPDATE public.performance_logs SET is_active_reference = false
   WHERE athlete_id = p_athlete AND metric_name = p_metric AND is_active_reference;
  INSERT INTO public.performance_logs (athlete_id, metric_type, metric_name, value, unit, date, is_active_reference, coach_validated, notes)
  VALUES (p_athlete, 'reference', p_metric, p_value, p_unit, p_day, true, true, 'profil VC');
END $$;
REVOKE ALL ON FUNCTION public.cs_profile_write_ref(uuid, text, numeric, text, date) FROM PUBLIC, anon, authenticated;

-- Recalcule le profil VC et écrit les références. Renvoie le profil (null sans 2 durées).
CREATE OR REPLACE FUNCTION public.recompute_cs_profile(p_athlete uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_n int; v_durations int; v_slope numeric; v_inter numeric; v_r2 numeric; v_eb numeric; v_day date;
  v_cs numeric; v_e numeric; v_f numeric;
BEGIN
  SELECT count(*), count(DISTINCT duration_s),
         regr_slope(distance_m, duration_s), regr_intercept(distance_m, duration_s), regr_r2(distance_m, duration_s),
         regr_slope(ln(distance_m / duration_s * 3.6), ln(duration_s)), max(performed_at)
    INTO v_n, v_durations, v_slope, v_inter, v_r2, v_eb, v_day
    FROM public._cs_efforts(p_athlete) WHERE used;
  IF v_durations < 2 OR v_slope IS NULL OR v_slope <= 0 OR v_eb IS NULL THEN
    RETURN NULL;
  END IF;
  v_cs := v_slope * 3.6;
  v_e := v_eb + 1;
  v_f := CASE WHEN v_e > 0.93 THEN 0.85 WHEN v_e >= 0.9 THEN 0.84 ELSE 0.82 END;
  PERFORM public.cs_profile_write_ref(p_athlete, 'VC', round(v_cs, 2), 'km/h', v_day);
  PERFORM public.cs_profile_write_ref(p_athlete, 'Facteur d''endurance', round(v_e, 3), '', v_day);
  PERFORM public.cs_profile_write_ref(p_athlete, 'Vitesse seuil 1', round(v_cs * v_f, 2), 'km/h', v_day);
  RETURN jsonb_build_object('cs_kmh', v_cs, 'dprime_m', v_inter, 'e', v_e, 's1_factor', v_f, 's1_kmh', v_cs * v_f,
                            'r2', v_r2, 'n', v_n, 'day', v_day);
END $$;
REVOKE ALL ON FUNCTION public.recompute_cs_profile(uuid) FROM PUBLIC, anon, authenticated;

-- Nouvel effort saisi (séance de test complétée → résultat → valeurs) : profil recalculé.
CREATE OR REPLACE FUNCTION public.tg_cs_effort_values() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_athlete uuid;
BEGIN
  SELECT r.athlete_id INTO v_athlete
    FROM public.athlete_test_results r
    JOIN public.test_definitions d ON d.id = r.test_definition_id
    JOIN public.test_variables tv ON tv.id = NEW.variable_id
   WHERE r.id = NEW.result_id AND d.cs_effort_s IS NOT NULL AND tv.unit = 'm';
  IF v_athlete IS NOT NULL THEN
    PERFORM public.recompute_cs_profile(v_athlete);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Jamais bloquer l'enregistrement d'un test pour un calcul.
  RAISE WARNING 'tg_cs_effort_values: %', SQLERRM;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS athlete_test_values_cs_profile ON public.athlete_test_values;
CREATE TRIGGER athlete_test_values_cs_profile
  AFTER INSERT OR UPDATE OF value ON public.athlete_test_values
  FOR EACH ROW EXECUTE FUNCTION public.tg_cs_effort_values();

-- Le coach coche / décoche un effort (null : règle par défaut). Renvoie le profil recalculé.
CREATE OR REPLACE FUNCTION public.set_cs_effort_included(p_result_id uuid, p_included boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_athlete uuid;
BEGIN
  SELECT r.athlete_id INTO v_athlete
    FROM public.athlete_test_results r
    JOIN public.test_definitions d ON d.id = r.test_definition_id
   WHERE r.id = p_result_id AND d.cs_effort_s IS NOT NULL;
  IF v_athlete IS NULL THEN RAISE EXCEPTION 'Effort de vitesse critique introuvable'; END IF;
  IF NOT ((SELECT public.i_am_coach()) AND public.is_coach_of(v_athlete)) THEN
    RAISE EXCEPTION 'Réservé au coach de l''athlète' USING ERRCODE = '42501';
  END IF;
  UPDATE public.athlete_test_results SET cs_included = p_included WHERE id = p_result_id;
  RETURN public.recompute_cs_profile(v_athlete);
END $$;
REVOKE ALL ON FUNCTION public.set_cs_effort_included(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_cs_effort_included(uuid, boolean) TO authenticated;
