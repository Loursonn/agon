import { Link2, Unlink } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { LinkActivityPanel, type LinkablePlanned } from "@/features/coach/components/retours/LinkActivityDialog";
import { usePlanLinkDecision } from "@/features/shared/hooks/usePlannedVsDone";
import { C } from "@/lib/theme";

/**
 * Téléphone coach : lier / délier une activité de montre à une séance prévue,
 * dans une feuille du bas. Même contenu et mêmes règles que le dialogue des
 * Retours sur ordinateur (`LinkActivityPanel`), boutons de 44 px.
 */
export function PhoneLinkActivitySheet({ athleteId, planned, onClose }: {
  athleteId: string; planned: LinkablePlanned; onClose: () => void;
}) {
  const decide = usePlanLinkDecision(athleteId);
  return (
    <Drawer open onOpenChange={(o) => { if (!o && !decide.isPending) onClose(); }}>
      <DrawerContent style={{ background: C.s1, borderColor: C.brdL, color: C.tx }}>
        <div className="flex max-h-[80vh] flex-col gap-3 overflow-y-auto px-4 pt-1.5" style={{ paddingBottom: "calc(18px + env(safe-area-inset-bottom))" }}>
          <LinkActivityPanel
            athleteId={athleteId}
            planned={planned}
            active
            onClose={onClose}
            decide={decide}
            Title={DrawerTitle}
            Description={DrawerDescription}
            touch
          />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** Bouton « Lier » (séance manquée) ou « Délier » (séance liée en base), cible de 44 px. */
export function PhoneLinkButton({ linked, onClick }: { linked: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={linked ? "Voir ou délier l’activité de montre" : "Lier une activité de montre"}
      style={{
        flex: "none", height: 44, minWidth: 44, padding: "0 12px", borderRadius: 11, display: "inline-flex", alignItems: "center", gap: 6,
        background: "transparent", border: `1px solid ${C.brdL}`, color: linked ? C.tx2 : C.tx, fontSize: 13, fontFamily: "inherit", cursor: "pointer",
      }}
    >
      {linked ? <Unlink size={15} /> : <Link2 size={15} />}
      {linked ? "Délier" : "Lier"}
    </button>
  );
}
