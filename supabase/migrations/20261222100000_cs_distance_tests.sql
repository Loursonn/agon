-- Tests de vitesse critique sur distance fixe (décision d'Hugo, 2026-12-22 : « trois temps ou distances »).
--
-- - `test_definitions.cs_distance_m` : effort maximal de course sur cette distance ; le résultat
--   saisi est le temps. Un test est au temps (`cs_effort_s`) OU à la distance, jamais les deux.
-- - Banque commune : Course 1 000 / 1 500 / 2 000 / 3 000 m et Sprint 100 m (Vmax estimée).
-- - `_cs_efforts` lit les deux sortes ; sa signature et celle de `cs_efforts` ne changent pas.
--   Règle par défaut : le plus récent effort de chaque test (même durée ou même distance).
-- - La VC demande des efforts dont la plus longue durée fait au moins 1,3 fois la plus courte
--   (deux durées presque égales donnent une pente sans valeur). Même règle en TypeScript :
--   supabase/functions/_shared/domain/csProfile.ts (CS_MIN_DURATION_RATIO).
-- - `cs_efforts_hr_avg` : FC moyenne de chaque effort (repère de FC au seuil).
--
-- « Course 1200 m » (batterie HYROX) n'est pas marquée : la marquer changerait la VC d'athlètes
-- déjà testés. Additif : le client de prod (main) ne connaît pas la colonne.

ALTER TABLE public.test_definitions
  ADD COLUMN IF NOT EXISTS cs_distance_m integer;
DO $$ BEGIN
  ALTER TABLE public.test_definitions
    ADD CONSTRAINT test_definitions_cs_distance_m_check
    -- Sans BETWEEN : Postgres l'imbrique, et la CI (R2) verrait un écart de parenthèses avec schema.sql.
    CHECK (cs_distance_m IS NULL OR (cs_distance_m >= 400 AND cs_distance_m <= 10000 AND cs_effort_s IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
COMMENT ON COLUMN public.test_definitions.cs_distance_m IS
  'Effort maximal de course sur cette distance (m), résultat = temps : entre dans le profil de vitesse critique.';

-- ── Banque commune ──────────────────────────────────────────────────────────

INSERT INTO public.test_definitions (id, name, kind, created_by, is_global, description, protocol, category, fill_mode, cs_distance_m)
VALUES
  ('00000000-0000-0000-0000-0000000000e7', 'Course 1 000 m', 'preset', NULL, true,
   '1 000 m le plus vite possible : point court de la vitesse critique.',
   '{"text": "Échauffement 20 min. 1 000 m à fond sur parcours plat mesuré (piste idéale), départ lancé progressif puis allure régulière. Noter le temps, la FC moyenne et la FC max."}'::jsonb,
   'endurance', 'self', 1000),
  ('00000000-0000-0000-0000-0000000000e8', 'Course 1 500 m', 'preset', NULL, true,
   '1 500 m le plus vite possible : point de la vitesse critique.',
   '{"text": "Échauffement 20 min. 1 500 m à fond sur parcours plat mesuré (piste idéale), allure régulière. Noter le temps, la FC moyenne et la FC max."}'::jsonb,
   'endurance', 'self', 1500),
  ('00000000-0000-0000-0000-0000000000e9', 'Course 2 000 m', 'preset', NULL, true,
   '2 000 m le plus vite possible : point moyen de la vitesse critique.',
   '{"text": "Échauffement 20 min. 2 000 m à fond sur parcours plat mesuré (piste idéale), allure régulière. Noter le temps, la FC moyenne et la FC max."}'::jsonb,
   'endurance', 'self', 2000),
  ('00000000-0000-0000-0000-0000000000ea', 'Course 3 000 m', 'preset', NULL, true,
   '3 000 m le plus vite possible : point long de la vitesse critique.',
   '{"text": "Échauffement 20 min. 3 000 m à fond sur parcours plat mesuré (piste idéale), allure régulière. Noter le temps, la FC moyenne et la FC max."}'::jsonb,
   'endurance', 'self', 3000),
  ('00000000-0000-0000-0000-0000000000eb', 'Sprint 100 m', 'preset', NULL, true,
   '100 m le plus vite possible : estime la vitesse maximale (Vmax).',
   '{"text": "Échauffement complet : footing, gammes, 3 accélérations progressives de 60 m. 100 m à fond, départ arrêté, sur piste ou route plate. 2 essais, 6 à 8 min de repos entre les deux. Noter le meilleur temps au dixième."}'::jsonb,
   'vitesse', 'self', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.test_variables (id, test_definition_id, key, label, unit, value_type, better_when)
SELECT ('5e3c0a51-7c1e-4f0e-9a3e-1b7c0e' || d.x || v.n)::uuid, ('00000000-0000-0000-0000-0000000000' || d.x)::uuid,
       v.key, v.label, v.unit, v.value_type, v.better_when
  FROM (VALUES ('e7'), ('e8'), ('e9'), ('ea')) d(x)
 CROSS JOIN (VALUES
   ('3001', 'time_s', 'Temps', 's', 'duration', 'lower'),
   ('3002', 'hr_avg', 'FC moyenne', 'bpm', 'number', 'higher'),
   ('3003', 'hr_max', 'FC max', 'bpm', 'number', 'higher')) v(n, key, label, unit, value_type, better_when)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.test_variables (id, test_definition_id, key, label, unit, value_type, better_when)
VALUES ('5e3c0a51-7c1e-4f0e-9a3e-1b7c0eeb3001', '00000000-0000-0000-0000-0000000000eb', 'time_s', 'Temps', 's', 'number', 'lower')
ON CONFLICT (id) DO NOTHING;

-- ── Calcul ──────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public._cs_efforts(p_athlete uuid)
RETURNS TABLE (result_id uuid, performed_at date, created_at timestamptz, duration_s integer, distance_m numeric, cs_included boolean, used boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH e AS (
    SELECT r.id, r.performed_at, r.created_at, r.cs_included,
           -- Même test = même durée (positif) ou même distance (négatif).
           coalesce(d.cs_effort_s, -d.cs_distance_m) AS kind,
           coalesce(d.cs_effort_s,
             (SELECT round(atv.value)::integer FROM public.athlete_test_values atv
                JOIN public.test_variables tv ON tv.id = atv.variable_id
               WHERE atv.result_id = r.id AND tv.unit = 's' AND tv.key IN ('time_s', 'time')
                 AND atv.value BETWEEN 30 AND 7200
               ORDER BY tv.key LIMIT 1)) AS duration_s,
           coalesce(d.cs_distance_m::numeric,
             (SELECT atv.value FROM public.athlete_test_values atv
                JOIN public.test_variables tv ON tv.id = atv.variable_id
               WHERE atv.result_id = r.id AND tv.unit = 'm' AND tv.key IN ('distance_m', 'distance')
               ORDER BY tv.key LIMIT 1)) AS distance_m
      FROM public.athlete_test_results r
      JOIN public.test_definitions d ON d.id = r.test_definition_id
     WHERE r.athlete_id = p_athlete AND (d.cs_effort_s IS NOT NULL OR d.cs_distance_m IS NOT NULL)
  ), v AS (
    SELECT e.*, row_number() OVER (PARTITION BY e.kind ORDER BY e.performed_at DESC, e.created_at DESC) AS rn
      FROM e WHERE e.distance_m > 0 AND e.duration_s > 0
  )
  SELECT v.id, v.performed_at, v.created_at, v.duration_s, v.distance_m, v.cs_included,
         coalesce(v.cs_included, v.rn = 1)
    FROM v;
$$;
REVOKE ALL ON FUNCTION public._cs_efforts(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.recompute_cs_profile(p_athlete uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_n int; v_ratio numeric; v_slope numeric; v_inter numeric; v_r2 numeric; v_eb numeric; v_day date;
  v_cs numeric; v_e numeric; v_f numeric;
BEGIN
  SELECT count(*), max(duration_s)::numeric / nullif(min(duration_s), 0),
         regr_slope(distance_m, duration_s), regr_intercept(distance_m, duration_s), regr_r2(distance_m, duration_s),
         regr_slope(ln(distance_m / duration_s * 3.6), ln(duration_s)), max(performed_at)
    INTO v_n, v_ratio, v_slope, v_inter, v_r2, v_eb, v_day
    FROM public._cs_efforts(p_athlete) WHERE used;
  IF coalesce(v_ratio, 1) < 1.3 OR v_slope IS NULL OR v_slope <= 0 OR v_eb IS NULL THEN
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

CREATE OR REPLACE FUNCTION public.tg_cs_effort_values() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_athlete uuid;
BEGIN
  SELECT r.athlete_id INTO v_athlete
    FROM public.athlete_test_results r
    JOIN public.test_definitions d ON d.id = r.test_definition_id
    JOIN public.test_variables tv ON tv.id = NEW.variable_id
   WHERE r.id = NEW.result_id
     AND ((d.cs_effort_s IS NOT NULL AND tv.unit = 'm') OR (d.cs_distance_m IS NOT NULL AND tv.unit = 's'));
  IF v_athlete IS NOT NULL THEN
    PERFORM public.recompute_cs_profile(v_athlete);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Jamais bloquer l'enregistrement d'un test pour un calcul.
  RAISE WARNING 'tg_cs_effort_values: %', SQLERRM;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.set_cs_effort_included(p_result_id uuid, p_included boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_athlete uuid;
BEGIN
  SELECT r.athlete_id INTO v_athlete
    FROM public.athlete_test_results r
    JOIN public.test_definitions d ON d.id = r.test_definition_id
   WHERE r.id = p_result_id AND (d.cs_effort_s IS NOT NULL OR d.cs_distance_m IS NOT NULL);
  IF v_athlete IS NULL THEN RAISE EXCEPTION 'Effort de vitesse critique introuvable'; END IF;
  IF NOT ((SELECT public.i_am_coach()) AND public.is_coach_of(v_athlete)) THEN
    RAISE EXCEPTION 'Réservé au coach de l''athlète' USING ERRCODE = '42501';
  END IF;
  UPDATE public.athlete_test_results SET cs_included = p_included WHERE id = p_result_id;
  RETURN public.recompute_cs_profile(v_athlete);
END $$;
REVOKE ALL ON FUNCTION public.set_cs_effort_included(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_cs_effort_included(uuid, boolean) TO authenticated;

-- FC moyenne de chaque effort (même accès que `cs_efforts`).
CREATE OR REPLACE FUNCTION public.cs_efforts_hr_avg(p_athlete uuid)
RETURNS TABLE (result_id uuid, hr_avg integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT e.result_id,
         (SELECT round(atv.value)::integer
            FROM public.athlete_test_values atv
            JOIN public.test_variables tv ON tv.id = atv.variable_id
           WHERE atv.result_id = e.result_id AND tv.key IN ('hr_avg', 'fc_moy')
             AND atv.value BETWEEN 60 AND 240
           ORDER BY tv.key DESC LIMIT 1)
    FROM public._cs_efforts(p_athlete) e
   WHERE p_athlete = (SELECT auth.uid())
      OR ((SELECT public.i_am_coach()) AND public.is_coach_of(p_athlete));
$$;
REVOKE ALL ON FUNCTION public.cs_efforts_hr_avg(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cs_efforts_hr_avg(uuid) TO authenticated;
