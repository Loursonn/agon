-- Banque de tests commune (tests livrés, created_by IS NULL) : seul l'admin
-- peut la modifier ou la supprimer (décision Hugo 2026-12-07, chantier 9).
-- Jusqu'ici, tout coach / coach-athlète pouvait modifier ou supprimer un test
-- livré, pour tous les coachs (policies « *_coach_library », 20261107110000).
--
-- L'admin garde ses droits par les policies existantes :
--   td_update / td_delete (created_by = moi OU profiles.is_admin)
--   tv_insert / tv_update / tv_delete (test du créateur OU admin)
-- Les tests personnels d'un coach (created_by = lui) ne changent pas.
-- Lecture (td_select / tv_select) inchangée.
--
-- Client de prod (main) : il affiche encore Modifier / Supprimer sur les tests
-- livrés ; pour un coach non admin, l'action n'aura plus d'effet (0 ligne).
-- Aucune autre fonction n'écrit dans la banque commune côté client.

DROP POLICY IF EXISTS td_update_coach_library ON public.test_definitions;
DROP POLICY IF EXISTS td_delete_coach_library ON public.test_definitions;
DROP POLICY IF EXISTS tv_write_coach_library ON public.test_variables;
