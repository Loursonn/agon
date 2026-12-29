-- « Ma semaine type » et « Mon matériel » (C-semaine, demande d'Hugo du 28/12/2026).
--
--   athlete_week_days  une ligne par jour de la semaine : disponible ou non
--                      chaque semaine, moment préféré, durée maximum, note.
--   athlete_equipment  une ligne par équipement : accès oui / non. Pas de ligne
--                      = « non renseigné », jamais « non ».
--
-- Lecture et écriture : l'athlète et ses coachs (référent, co-coach).
-- Une indisponibilité récurrente n'excuse PAS une séance manquée : l'assiduité
-- et les notifications ne lisent que `athlete_life_events` (événements datés).
--
-- Additif : aucune table existante modifiée. Client de prod (main) : ne lit ni
-- n'écrit ces tables.

CREATE TABLE IF NOT EXISTS public.athlete_week_days (
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  dow smallint NOT NULL,
  available boolean NOT NULL,
  moment text,
  max_minutes smallint,
  note text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (athlete_id, dow),
  CONSTRAINT athlete_week_days_dow_check CHECK (dow BETWEEN 0 AND 6),
  CONSTRAINT athlete_week_days_moment_check CHECK (moment IN ('matin', 'midi', 'soir')),
  CONSTRAINT athlete_week_days_minutes_check CHECK (max_minutes BETWEEN 10 AND 600),
  CONSTRAINT athlete_week_days_note_len CHECK (length(note) <= 200),
  -- Jour indisponible : ni moment ni durée.
  CONSTRAINT athlete_week_days_unavailable_check CHECK (available OR (moment IS NULL AND max_minutes IS NULL))
);

COMMENT ON TABLE public.athlete_week_days IS 'Semaine type de l''athlète (dow : 0 = lundi … 6 = dimanche)';
COMMENT ON COLUMN public.athlete_week_days.moment IS 'matin | midi | soir ; null = peu importe';
COMMENT ON COLUMN public.athlete_week_days.max_minutes IS 'Durée maximum en minutes (120 = 2 h et plus) ; null = non précisée';

CREATE TABLE IF NOT EXISTS public.athlete_equipment (
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item text NOT NULL,
  has_access boolean NOT NULL,
  note text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (athlete_id, item),
  -- La liste vit dans l'app (src/lib/equipment.ts) : en ajouter un ne demande pas de migration.
  CONSTRAINT athlete_equipment_item_check CHECK (item ~ '^[a-z][a-z0-9_]{1,39}$'),
  CONSTRAINT athlete_equipment_note_len CHECK (length(note) <= 300)
);

COMMENT ON TABLE public.athlete_equipment IS 'Matériel accessible à l''athlète ; pas de ligne = non renseigné ; item « autre » = texte libre dans note';

DROP TRIGGER IF EXISTS athlete_week_days_updated_at ON public.athlete_week_days;
CREATE TRIGGER athlete_week_days_updated_at BEFORE UPDATE ON public.athlete_week_days
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS athlete_equipment_updated_at ON public.athlete_equipment;
CREATE TRIGGER athlete_equipment_updated_at BEFORE UPDATE ON public.athlete_equipment
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.athlete_week_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.athlete_equipment ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS athlete_week_days_all ON public.athlete_week_days;
CREATE POLICY athlete_week_days_all ON public.athlete_week_days FOR ALL TO authenticated
  USING (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)))
  WITH CHECK (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));

DROP POLICY IF EXISTS athlete_equipment_all ON public.athlete_equipment;
CREATE POLICY athlete_equipment_all ON public.athlete_equipment FOR ALL TO authenticated
  USING (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)))
  WITH CHECK (athlete_id = (SELECT auth.uid()) OR ((SELECT public.i_am_coach()) AND public.is_coach_of(athlete_id)));

REVOKE ALL ON public.athlete_week_days, public.athlete_equipment FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.athlete_week_days, public.athlete_equipment TO authenticated;
