-- Feu du matin enregistré (décision Hugo, 29/11) : le feu reste calculé dans
-- l'app (`_shared/domain/wellnessLight.ts`) ; le résultat (couleur + phrase)
-- est enregistré là où il est calculé (Aujourd'hui athlète, Retours coach) pour
-- que l'accueil coach lise le même feu pour tous ses athlètes en une requête.
-- Additive : une table, une RPC d'écriture.

CREATE TABLE IF NOT EXISTS public.wellness_lights (
  athlete_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day         date NOT NULL,
  light       text NOT NULL CHECK (light IN ('green','orange','red')),
  sentence    text NOT NULL CHECK (char_length(sentence) <= 400),
  version     text NOT NULL CHECK (char_length(version) <= 40),
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (athlete_id, day)
);
COMMENT ON TABLE public.wellness_lights IS
  'Feu du matin calculé par l''app (vert/orange/rouge + phrase), un par athlète et par jour. Écriture : wellness_light_save.';

ALTER TABLE public.wellness_lights ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wellness_lights FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.wellness_lights FROM authenticated;
GRANT SELECT ON public.wellness_lights TO authenticated;

DROP POLICY IF EXISTS wellness_lights_select ON public.wellness_lights;
CREATE POLICY wellness_lights_select ON public.wellness_lights FOR SELECT TO authenticated
  USING (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));

CREATE OR REPLACE FUNCTION public.wellness_light_save(
  p_athlete uuid, p_day date, p_light text, p_sentence text, p_version text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (auth.uid() = p_athlete OR public.is_coach_of(p_athlete)) THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  -- Pas de feu daté du futur ni de plus de 2 jours.
  IF p_day > current_date + 1 OR p_day < current_date - 2 THEN
    RAISE EXCEPTION 'day out of range' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.wellness_lights AS w (athlete_id, day, light, sentence, version, computed_at)
  VALUES (p_athlete, p_day, p_light, left(p_sentence, 400), left(p_version, 40), now())
  ON CONFLICT (athlete_id, day) DO UPDATE
    SET light = EXCLUDED.light, sentence = EXCLUDED.sentence, version = EXCLUDED.version, computed_at = now()
    WHERE (w.light, w.sentence, w.version) IS DISTINCT FROM (EXCLUDED.light, EXCLUDED.sentence, EXCLUDED.version);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.wellness_light_save(uuid, date, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wellness_light_save(uuid, date, text, text, text) TO authenticated;
