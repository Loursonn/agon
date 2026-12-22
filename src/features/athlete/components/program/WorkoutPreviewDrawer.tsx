import { ShareSessionButton } from "@/features/athlete/components/share/ShareSessionButton";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import type { WeekSession } from "@/features/shared/hooks/useActivePlan";
import { isMissedWeekSession } from "@/features/athlete/components/program/programUtils";
import { useBackToClose } from "@/features/shared/hooks/useBackToClose";
import { useWorkoutSession } from "@/features/shared/hooks/useWorkoutSession";
import { WorkoutBlocsPreview } from "@/features/athlete/components/workout-detail/WorkoutBlocsPreview";

// ── Workout preview drawer ────────────────────────────────────────────────────


export function WorkoutPreviewDrawer({
  session,
  today,
  onStart,
  onReschedule,
  onShare,
  onClose,
}: {
  session: WeekSession;
  today: string;
  /** Change de page : naviguer avec `replace: true` (voir useBackToClose). */
  onStart?: () => void;
  onReschedule: () => void;
  /** Partage en story : le tiroir se ferme, la page ouvre le partage. */
  onShare: () => void;
  onClose: () => void;
}) {
  const workout = useWorkoutSession(session.id);
  useBackToClose(onClose);
  const isPast = session.scheduledDate < today;
  const canMove = !isPast || isMissedWeekSession(session, today);

  return (
    <Drawer open onOpenChange={(v) => !v && onClose()}>
      <DrawerContent className="flex max-h-[86vh] flex-col border-t-agon-brd bg-agon-s1 p-0">
        <DrawerHeader className="flex shrink-0 flex-row items-center gap-3 space-y-0 px-5 pb-2 pt-4">
          <DrawerTitle className="min-w-0 flex-1 text-[17px] font-semibold leading-tight text-agon-tx">
            {session.sessionName}
          </DrawerTitle>
          <ShareSessionButton target={{ kind: "workout", id: session.id }} onOpen={onShare} />
        </DrawerHeader>

        {/* Blocs — scrollable */}
        {workout.isLoading ? (
          <div className="px-4 py-6 text-center text-[12px] text-agon-tx3">
            Chargement…
          </div>
        ) : workout.blocs.length > 0 ? (
          <div className="flex-1 overflow-y-auto px-4 [scrollbar-width:none]">
            <WorkoutBlocsPreview blocs={workout.blocs} />
          </div>
        ) : null}

        {/* Actions — sticky */}
        <div className="flex shrink-0 flex-col gap-2 px-4 pb-6 pt-3">
          {onStart && (
            <button
              onClick={onStart}
              className="h-[52px] w-full cursor-pointer rounded-xl border-none bg-agon-accent font-[inherit] text-[15px] font-semibold text-agon-ink"
            >
              Démarrer la séance ▶
            </button>
          )}

          {canMove && (
            <button
              onClick={onReschedule}
              className="h-12 w-full cursor-pointer rounded-xl border border-agon-brd-l bg-transparent font-[inherit] text-[14px] font-medium text-agon-tx"
            >
              Déplacer à une autre date
            </button>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
