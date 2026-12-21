-- Résultats du test VC : FC max atteinte pendant les efforts + « calculer les zones FC depuis les tests ».
--
-- - `cs_efforts_hr(athlète)` : FC max saisie sur chaque effort de VC (variable `hr_max` du test
--   Course 3 min, 6 min, 12 min…). Même contrôle d'accès que `cs_efforts` (athlète ou son coach).
-- - `apply_cs_hr_max(athlète, valeur)` : le coach valide la FC max déduite des tests ; elle devient la
--   référence « FCmax » (notes = 'profil VC' : l'écran affiche alors « Test VC » comme source).
--
-- Additif : aucune colonne, aucune table. Le client de prod (main) ne les appelle pas.

CREATE OR REPLACE FUNCTION public.cs_efforts_hr(p_athlete uuid)
RETURNS TABLE (result_id uuid, hr_max integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT e.result_id,
         (SELECT round(atv.value)::integer
            FROM public.athlete_test_values atv
            JOIN public.test_variables tv ON tv.id = atv.variable_id
           WHERE atv.result_id = e.result_id AND tv.key IN ('hr_max', 'fc_max')
             AND atv.value BETWEEN 80 AND 250
           ORDER BY tv.key LIMIT 1)
    FROM public._cs_efforts(p_athlete) e
   WHERE p_athlete = (SELECT auth.uid())
      OR ((SELECT public.i_am_coach()) AND public.is_coach_of(p_athlete));
$$;
REVOKE ALL ON FUNCTION public.cs_efforts_hr(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cs_efforts_hr(uuid) TO authenticated;

-- Le coach (référent ou co-coach) adopte la FC max des tests : nouvelle référence active.
CREATE OR REPLACE FUNCTION public.apply_cs_hr_max(p_athlete uuid, p_value integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT ((SELECT public.i_am_coach()) AND public.is_coach_of(p_athlete)) THEN
    RAISE EXCEPTION 'réservé au coach de l''athlète' USING ERRCODE = '42501';
  END IF;
  IF p_value IS NULL OR p_value NOT BETWEEN 100 AND 250 THEN
    RAISE EXCEPTION 'FC max invalide' USING ERRCODE = '22023';
  END IF;
  UPDATE public.performance_logs SET is_active_reference = false
   WHERE athlete_id = p_athlete AND metric_name = 'FCmax' AND is_active_reference;
  INSERT INTO public.performance_logs (athlete_id, metric_type, metric_name, value, unit, date, is_active_reference, coach_validated, notes, created_by)
  VALUES (p_athlete, 'reference', 'FCmax', p_value, 'bpm', current_date, true, true, 'profil VC', (SELECT auth.uid()));
END $$;
REVOKE ALL ON FUNCTION public.apply_cs_hr_max(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_cs_hr_max(uuid, integer) TO authenticated;
