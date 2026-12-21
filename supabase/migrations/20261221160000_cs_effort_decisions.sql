-- Efforts détectés automatiquement (profil de vitesse critique), décision du coach.
--
-- Agon cherche dans les séances de course importées ou synchronisées le meilleur
-- effort de 3, 6 et 12 min (côté navigateur du coach) et le lui PROPOSE comme
-- test « Course N min ». Cette table retient ce qu'il en a fait pour ne pas
-- reproposer : « counted » (compté : un résultat de test a été créé), « ignored »
-- (refusé). Un effort jamais décidé n'a pas de ligne.
--
-- Le coach écrit directement (RLS : référent ou co-coach via is_coach_of). Rien
-- n'est jamais créé sans son clic. Additif : le client de prod (main) ne lit ni
-- n'écrit cette table.

CREATE TABLE IF NOT EXISTS public.cs_effort_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL REFERENCES public.provider_activities(id) ON DELETE CASCADE,
  duration_s integer NOT NULL CHECK (duration_s BETWEEN 60 AND 3600),
  decision text NOT NULL CHECK (decision IN ('counted', 'ignored')),
  result_id uuid REFERENCES public.athlete_test_results(id) ON DELETE SET NULL,
  decided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decided_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cs_effort_decisions_unique UNIQUE (activity_id, duration_s)
);

CREATE INDEX IF NOT EXISTS cs_effort_decisions_athlete_idx ON public.cs_effort_decisions (athlete_id);
CREATE INDEX IF NOT EXISTS cs_effort_decisions_result_idx ON public.cs_effort_decisions (result_id);
CREATE INDEX IF NOT EXISTS cs_effort_decisions_decided_by_idx ON public.cs_effort_decisions (decided_by);

ALTER TABLE public.cs_effort_decisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cs_effort_decisions_select ON public.cs_effort_decisions;
CREATE POLICY cs_effort_decisions_select ON public.cs_effort_decisions FOR SELECT TO authenticated USING (
  ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id))
);

DROP POLICY IF EXISTS cs_effort_decisions_insert ON public.cs_effort_decisions;
CREATE POLICY cs_effort_decisions_insert ON public.cs_effort_decisions FOR INSERT TO authenticated WITH CHECK (
  ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id))
  AND EXISTS (SELECT 1 FROM public.provider_activities a WHERE a.id = activity_id AND a.athlete_id = cs_effort_decisions.athlete_id)
);

DROP POLICY IF EXISTS cs_effort_decisions_update ON public.cs_effort_decisions;
CREATE POLICY cs_effort_decisions_update ON public.cs_effort_decisions FOR UPDATE TO authenticated
  USING (((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)))
  WITH CHECK (((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));

DROP POLICY IF EXISTS cs_effort_decisions_delete ON public.cs_effort_decisions;
CREATE POLICY cs_effort_decisions_delete ON public.cs_effort_decisions FOR DELETE TO authenticated USING (
  ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id))
);

REVOKE ALL ON public.cs_effort_decisions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cs_effort_decisions TO authenticated;

COMMENT ON TABLE public.cs_effort_decisions IS
  'Efforts de 3/6/12 min détectés dans une séance de course : compté comme test ou ignoré par le coach (jamais reproposé).';
