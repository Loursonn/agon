-- Bilan de période partagé avec l'athlète, chiffres figés (P45, étape 4).
--
-- Le coach partage le bilan qu'il a sous les yeux : `payload` garde le résultat
-- du calcul (`Bilan`, champ `version`) et les points « À retenir » au jour du
-- partage. Le client en retire avant l'écriture ce qui reste au coach : raisons
-- d'annulation, liste des séances, saisies manquantes.
--
-- Montre : `payload_declared` est le même bilan sans aucune valeur de montre
-- (null si aucune n'a servi). Quand des sorties sont effacées (déconnexion,
-- retrait d'un accord, activité retirée), il remplace `payload` : aucune copie
-- d'une donnée de montre ne survit à son effacement.
--
-- Droits : athlète (les siens, lecture), référent et co-coach (lecture, partage,
-- retrait). Rien pour le staff ni anon : wellness et douleur sont dedans.
-- Additif : le client de prod (main) ne lit ni n'écrit cette table.

CREATE TABLE IF NOT EXISTS public.bilan_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  from_day date NOT NULL,
  to_day date NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  payload_declared jsonb CHECK (payload_declared IS NULL OR jsonb_typeof(payload_declared) = 'object'),
  message text CHECK (char_length(message) <= 2000),
  shared_by uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  shared_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz,
  CONSTRAINT bilan_shares_days CHECK (from_day <= to_day AND to_day - from_day < 90),
  CONSTRAINT bilan_shares_unique UNIQUE (athlete_id, from_day, to_day)
);

CREATE INDEX IF NOT EXISTS bilan_shares_shared_by_idx ON public.bilan_shares (shared_by);

ALTER TABLE public.bilan_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bilan_shares_select ON public.bilan_shares;
CREATE POLICY bilan_shares_select ON public.bilan_shares FOR SELECT TO authenticated USING (
  athlete_id = (SELECT auth.uid())
  OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id))
);

DROP POLICY IF EXISTS bilan_shares_insert ON public.bilan_shares;
CREATE POLICY bilan_shares_insert ON public.bilan_shares FOR INSERT TO authenticated WITH CHECK (
  shared_by = (SELECT auth.uid())
  AND (SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)
);

-- Partager à nouveau la même période remplace le bilan figé.
DROP POLICY IF EXISTS bilan_shares_update ON public.bilan_shares;
CREATE POLICY bilan_shares_update ON public.bilan_shares FOR UPDATE TO authenticated
  USING ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id))
  WITH CHECK (
    shared_by = (SELECT auth.uid())
    AND (SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)
  );

DROP POLICY IF EXISTS bilan_shares_delete ON public.bilan_shares;
CREATE POLICY bilan_shares_delete ON public.bilan_shares FOR DELETE TO authenticated USING (
  (SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)
);

REVOKE ALL ON public.bilan_shares FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bilan_shares TO authenticated;

-- L'athlète a ouvert son bilan : seule écriture qu'il peut faire.
CREATE OR REPLACE FUNCTION public.mark_bilan_share_seen(p_share uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.bilan_shares SET seen_at = now()
  WHERE id = p_share AND athlete_id = (SELECT auth.uid()) AND seen_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.mark_bilan_share_seen(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_bilan_share_seen(uuid) TO authenticated;

-- Une requête par effacement, quel que soit le nombre de sorties. 7 jours de
-- marge : une sortie peut être rattachée à une séance d'un jour voisin.
CREATE OR REPLACE FUNCTION public.bilan_shares_forget_watch()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.bilan_shares b
  SET payload = b.payload_declared, payload_declared = NULL
  FROM (SELECT athlete_id, min(local_date) AS first_day, max(local_date) AS last_day FROM gone GROUP BY athlete_id) g
  WHERE b.athlete_id = g.athlete_id
    AND b.payload_declared IS NOT NULL
    AND b.from_day <= g.last_day + 7 AND b.to_day >= g.first_day - 7;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.bilan_shares_forget_watch() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS bilan_shares_forget_watch ON public.provider_activities;
CREATE TRIGGER bilan_shares_forget_watch
  AFTER DELETE ON public.provider_activities
  REFERENCING OLD TABLE AS gone
  FOR EACH STATEMENT EXECUTE FUNCTION public.bilan_shares_forget_watch();

COMMENT ON TABLE public.bilan_shares IS
  'Bilan de période partagé par le coach, chiffres figés au jour du partage. payload_declared : le même sans valeur de montre, il prend la place de payload quand les sorties sont effacées.';
