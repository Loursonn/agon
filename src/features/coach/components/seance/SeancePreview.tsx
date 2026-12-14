import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { SeanceView } from "@/features/shared/components/seance/SeanceView";
import { PlannedSessionActions } from "@/features/coach/components/seance/PlannedSessionActions";
import { useSelectedAthlete } from "@/features/coach/context/SelectedAthleteContext";
import { plannedEnergyOf, seanceNavState } from "@/lib/linkedActivity";
import { C } from "@/lib/theme";

/**
 * Aperçu centré d'une activité de montre (onglet Séance) par-dessus la page,
 * au lieu d'ouvrir une nouvelle page : le coach qui parcourt ses Retours
 * ferme l'aperçu et retrouve la vue telle qu'il l'avait laissée.
 *
 * Une page qui pose `SeancePreviewProvider` fait ouvrir l'aperçu à tous ses
 * clics sur une séance réalisée (`useSeancePreview`, `useOpenLinkedActivity`) ;
 * ailleurs, ces clics ouvrent toujours la page de la séance.
 */
type OpenPreview = (activityId: string, plannedEnergyId?: string | null) => void;

const SeancePreviewContext = createContext<OpenPreview | null>(null);

/** Ouvre l'aperçu de la séance, ou `null` hors d'une page qui l'accueille. */
export function useSeancePreview(): OpenPreview | null {
  return useContext(SeancePreviewContext);
}

interface Shown {
  activityId: string;
  plannedEnergyId: string | null;
}

export function SeancePreviewProvider({ athleteId, children }: { athleteId: string | undefined; children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const open = useCallback<OpenPreview>(
    (activityId, plannedEnergyId = null) => setShown({ activityId, plannedEnergyId }),
    [],
  );
  const value = useMemo(() => (athleteId ? open : null), [athleteId, open]);
  return (
    <SeancePreviewContext.Provider value={value}>
      {children}
      {athleteId && shown && (
        <SeancePreviewDialog
          athleteId={athleteId}
          activityId={shown.activityId}
          plannedEnergyId={shown.plannedEnergyId}
          onClose={() => setShown(null)}
        />
      )}
    </SeancePreviewContext.Provider>
  );
}

function SeancePreviewDialog({ athleteId, activityId, plannedEnergyId, onClose }: {
  athleteId: string;
  activityId: string;
  plannedEnergyId: string | null;
  onClose: () => void;
}) {
  const { selectedAthlete } = useSelectedAthlete();
  const first = selectedAthlete?.full_name?.trim().split(/\s+/)[0] ?? null;
  // Même état que la navigation : `plannedEnergyOf` relit la séance prévue de la vue d'origine.
  const state = plannedEnergyId ? seanceNavState({ to: "", label: "" }, plannedEnergyId) : null;
  return (
    <DialogPrimitive.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogPrimitive.Portal>
        {/* Le voile porte la fenêtre et défile : pas de `transform`, qui casserait les
            fenêtres en `position: fixed` ouvertes depuis l'aperçu (« Voir le prévu »). */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-[400] flex items-start justify-center overflow-y-auto bg-black/65 px-6 py-8">
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="w-full max-w-[1240px] rounded-[14px] border border-agon-brd shadow-2xl outline-none"
            style={{ background: C.bg }}
          >
            <DialogPrimitive.Title className="sr-only">Aperçu de la séance</DialogPrimitive.Title>
            <SeanceView
              athleteId={athleteId}
              activityId={activityId}
              role="coach"
              athleteFirstName={first}
              back={{ to: "", label: "Fermer", onClose }}
              thresholdsLink={`/coach/athletes/${athleteId}/profil?view=performance&s=tests`}
              plannedEnergyId={plannedEnergyId}
              plannedActions={(link) => {
                const assignmentId = plannedEnergyOf(link, state);
                return assignmentId ? <PlannedSessionActions athleteId={athleteId} assignmentId={assignmentId} /> : null;
              }}
            />
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
