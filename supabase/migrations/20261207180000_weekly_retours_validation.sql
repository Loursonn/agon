-- « Bilan de la semaine » validé par le coach (décision Hugo 2026-12-07).
--
-- Le lundi, le coach relit la semaine écoulée dans Suivi › Retours, écrit son
-- retour, programme la suite, puis valide : la semaine passe « Validé ».
-- L'accueil coach liste chaque athlète avec ce statut (semaine écoulée).
-- Côté coach seulement : l'app athlète n'affiche rien. Annulable.
--
-- La validation vit sur la ligne du retour hebdo (`weekly_retours`, une par
-- athlète et par semaine) : pas de nouvelle table. Valider sans retour écrit
-- crée la ligne avec un commentaire vide (les listes de l'athlète ignorent
-- déjà les retours vides).
--
-- Seule écriture : la RPC `set_week_validation` (référent ou co-coach), qui ne
-- touche que les deux colonnes de validation. Passer par l'update direct
-- échouerait pour le co-coach (WITH CHECK de wr_coach_all : coach_id = moi).
--
-- Client de prod (main) : il ne lit ni n'écrit ces colonnes ; `upsert` du
-- retour (coachRetours.ts) ne les cite pas et les garde donc intactes.

ALTER TABLE public.weekly_retours
  ADD COLUMN IF NOT EXISTS validated_at timestamptz,
  ADD COLUMN IF NOT EXISTS validated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS weekly_retours_validated_by_fk_idx
  ON public.weekly_retours (validated_by);

CREATE OR REPLACE FUNCTION public.set_week_validation(p_athlete_id uuid, p_week date, p_validated boolean)
RETURNS public.weekly_retours
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.weekly_retours;
BEGIN
  IF v_uid IS NULL OR NOT (public.i_am_coach() AND public.is_coach_of(p_athlete_id)) THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_week IS NULL OR extract(isodow FROM p_week) <> 1 THEN
    RAISE EXCEPTION 'week must start on a Monday';
  END IF;

  IF p_validated THEN
    INSERT INTO public.weekly_retours (athlete_id, coach_id, week_start, validated_at, validated_by)
    VALUES (p_athlete_id, v_uid, p_week, now(), v_uid)
    ON CONFLICT (athlete_id, week_start)
      DO UPDATE SET validated_at = now(), validated_by = v_uid
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.weekly_retours
       SET validated_at = NULL, validated_by = NULL
     WHERE athlete_id = p_athlete_id AND week_start = p_week
    RETURNING * INTO v_row;
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.set_week_validation(uuid, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_week_validation(uuid, date, boolean) TO authenticated;
