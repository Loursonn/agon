-- Suivi de la femme : index sur les deux clés étrangères vers profiles
-- (test CI db_hygiene « plus aucune FK sans index »). Accélère le
-- ON DELETE SET NULL à la suppression d'un compte de coach.
CREATE INDEX IF NOT EXISTS female_tracking_changed_by_idx ON public.female_tracking (changed_by);
CREATE INDEX IF NOT EXISTS female_alert_acks_acked_by_idx ON public.female_alert_acks (acked_by);
