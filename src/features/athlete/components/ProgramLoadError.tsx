import { Button } from "@/ui/Button";
import { EmptyState } from "@/ui/EmptyState";

/**
 * Programme illisible (réseau, serveur) : surtout pas « Repos » ni « Aucune
 * séance », l'athlète croirait que rien n'est prévu.
 */
export function ProgramLoadError({ onRetry, busy = false }: { onRetry: () => void; busy?: boolean }) {
  return (
    <div role="alert" className="rounded-xl border border-agon-brd bg-agon-s1">
      <EmptyState
        className="py-8"
        title="Tes séances n'ont pas pu être chargées"
        description="Ton programme est toujours là. Vérifie ta connexion puis réessaie."
        action={<Button variant="secondary" disabled={busy} onClick={onRetry}>{busy ? "Chargement…" : "Réessayer"}</Button>}
      />
    </div>
  );
}
