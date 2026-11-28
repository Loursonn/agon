-- « Masquer » une séance énergie / spécifique de la bibliothèque du coach.
--
-- hidden_at : la séance n'apparaît plus dans les listes ni les sélecteurs,
-- reste consultable via le filtre « Masquées » et peut être réaffichée.
-- Distinct de archived_at, qui marque une séance supprimée mais conservée
-- parce qu'elle est déjà programmée chez un athlète (delete_energy_session).
-- Les séances programmées (energy_session_assignments) ne sont pas touchées.
-- Écriture couverte par les policies UPDATE existantes (es_update_author…).

ALTER TABLE public.energy_sessions
  ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
