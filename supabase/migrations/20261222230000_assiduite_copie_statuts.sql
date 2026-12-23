-- P45, étape 1 : copie des statuts des séances, pour pouvoir revenir en arrière.
--
-- Appliquée juste après 20261222220000 et avant le premier entretien de nuit :
-- les statuts copiés sont ceux d'avant la migration, sauf pour les valeurs que
-- la reprise du passé avait déjà réécrites, laissées vides :
--   - statut et date de fin des séances validées par leur RPE (avant : à faire,
--     en cours ou manquée) ;
--   - ancienne date des séances reliées à leur jumelle (avant : vide).
--
-- Aucune saisie, aucun RPE, aucune note. Aucun accès depuis l'app (RLS sans
-- policy). À SUPPRIMER plus tard, avec l'accord d'Hugo :
--   DROP TABLE public.session_status_backup;
--
-- ── Retour arrière (à la main, essayé sur la base de test) ──────────────────
--
--   BEGIN;
--   -- Passées « manquées » par l'entretien de nuit après la copie.
--   UPDATE public.workout_logs w SET status = c.status
--     FROM public.session_status_backup c
--    WHERE c.session_type = 'workout' AND c.session_id = w.id
--      AND c.status IN ('planned', 'in_progress') AND w.status = 'missed';
--   UPDATE public.energy_session_assignments a SET status = c.status
--     FROM public.session_status_backup c
--    WHERE c.session_type = 'energy' AND c.session_id = a.id
--      AND c.status IN ('planned', 'in_progress') AND a.status = 'missed';
--   -- Validées par leur RPE à la migration (statut d'avant inconnu).
--   UPDATE public.workout_logs w SET status = 'missed', completed_at = NULL
--     FROM public.session_status_backup c
--    WHERE c.session_type = 'workout' AND c.session_id = w.id
--      AND c.status IS NULL AND w.validation_source = 'rpe';
--   UPDATE public.energy_session_assignments a SET status = 'planned'
--     FROM public.session_status_backup c
--    WHERE c.session_type = 'energy' AND c.session_id = a.id
--      AND c.status IS NULL AND a.validation_source = 'rpe';
--   -- Anciennes dates ajoutées par la reprise.
--   UPDATE public.workout_logs w SET original_scheduled_date = NULL
--     FROM public.session_status_backup c
--    WHERE c.session_type = 'workout' AND c.session_id = w.id
--      AND c.original_scheduled_date IS NULL AND w.original_scheduled_date IS NOT NULL
--      AND EXISTS (SELECT 1 FROM public.workout_logs s
--                   WHERE s.athlete_id = w.athlete_id AND s.session_id = w.session_id
--                     AND s.status = 'skipped' AND s.moved_to = w.scheduled_date
--                     AND s.scheduled_date = w.original_scheduled_date);
--   COMMIT;

SET lock_timeout = '3s';

CREATE TABLE IF NOT EXISTS public.session_status_backup (
  session_type            text        NOT NULL CHECK (session_type IN ('workout', 'energy')),
  session_id              uuid        NOT NULL,
  athlete_id              uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status                  text,
  completed_at            timestamptz,
  original_scheduled_date date,
  updated_at              timestamptz,
  copied_at               timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_type, session_id)
);
ALTER TABLE public.session_status_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.session_status_backup FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS session_status_backup_athlete ON public.session_status_backup (athlete_id);
COMMENT ON TABLE public.session_status_backup IS
  'Copie des statuts au 22/12/2026 (retour arrière de 20261222220000). Temporaire.';

-- Toutes les lignes réécrites par la reprise partagent la même heure de mise à
-- jour (une seule transaction) : celle des clôtures de nuit qu'elle a marquées.
WITH migration AS (
  SELECT updated_at AS at FROM public.workout_logs
   WHERE validation_source = 'auto'
   GROUP BY updated_at ORDER BY count(*) DESC LIMIT 1
)
INSERT INTO public.session_status_backup
  (session_type, session_id, athlete_id, status, completed_at, original_scheduled_date, updated_at)
SELECT 'workout', w.id, w.athlete_id,
       CASE WHEN x.rpe THEN NULL ELSE w.status END,
       CASE WHEN x.rpe THEN NULL ELSE w.completed_at END,
       CASE WHEN x.touched AND EXISTS (
              SELECT 1 FROM public.workout_logs s
               WHERE s.athlete_id = w.athlete_id AND s.session_id = w.session_id
                 AND s.status = 'skipped' AND s.moved_to = w.scheduled_date
                 AND s.scheduled_date = w.original_scheduled_date)
            THEN NULL ELSE w.original_scheduled_date END,
       CASE WHEN x.touched THEN NULL ELSE w.updated_at END
  FROM public.workout_logs w
  LEFT JOIN migration m ON true
 CROSS JOIN LATERAL (
   SELECT coalesce(w.updated_at = m.at, false) AS touched,
          coalesce(w.updated_at = m.at AND w.validation_source = 'rpe', false) AS rpe
 ) x
UNION ALL
SELECT 'energy', a.id, a.athlete_id,
       CASE WHEN x.rpe THEN NULL ELSE a.status END,
       NULL,
       a.original_scheduled_date,
       CASE WHEN x.rpe THEN NULL ELSE a.updated_at END
  FROM public.energy_session_assignments a
  LEFT JOIN migration m ON true
 CROSS JOIN LATERAL (
   SELECT coalesce(a.updated_at = m.at AND a.validation_source = 'rpe', false) AS rpe
 ) x
ON CONFLICT DO NOTHING;

RESET lock_timeout;
