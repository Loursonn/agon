import { toast } from "sonner";

/**
 * Un RPE noté sur une séance passée non validée la valide : la base pose alors
 * `validation_source = 'rpe'`. On le dit, avec « Annuler » juste après (RPE
 * retiré = séance de nouveau non validée). Rend `false` si rien n'a été validé.
 */
export function announceRpeValidation(row: unknown, undo: () => Promise<unknown>): boolean {
  if ((row as { validation_source?: string | null } | null | undefined)?.validation_source !== "rpe") return false;
  toast.success("Séance validée par ton RPE", {
    duration: 10_000,
    action: {
      label: "Annuler",
      onClick: () => { void undo().catch(() => toast.error("Annulation impossible")); },
    },
  });
  return true;
}
