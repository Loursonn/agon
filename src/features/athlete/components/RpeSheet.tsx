import { useState } from "react";
import { RpePicker } from "@/features/athlete/components/session/RpePicker";
import { cn } from "@/lib/utils";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useUpsertWorkoutRpe } from "@/features/shared/hooks/useUpsertWorkoutRpe";

interface RpeSheetProps {
  sessionId: string;
  scheduledDate?: string;
  onClose: () => void;
}

export function RpeSheet({ sessionId, scheduledDate, onClose }: RpeSheetProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const { athleteId } = useAthleteContext();
  const { mutate, isPending } = useUpsertWorkoutRpe(athleteId, sessionId, scheduledDate);

  function handleSubmit() {
    if (selected == null) { onClose(); return; }
    mutate(selected, { onSettled: onClose });
  }

  return (
    <>
      {/* Backdrop */}
      <div onClick={onClose} className="fixed inset-0 z-[100] bg-black/60" />

      {/* Sheet */}
      <div
        className="fixed inset-x-0 bottom-0 z-[101] rounded-t-[6px] border-t border-agon-brd bg-agon-s1 px-5 pb-10 pt-6"
        style={{ animation: "rpeSlideUp 220ms ease-out" }}
      >
        <style>{`
          @keyframes rpeSlideUp {
            from { transform: translateY(100%); opacity: 0; }
            to   { transform: translateY(0);    opacity: 1; }
          }
        `}</style>

        {/* Handle */}
        <div className="mx-auto mb-5 h-1 w-9 rounded-[2px] bg-agon-brd-l" />

        <div className="mb-1 text-[16px] font-extrabold text-agon-tx">
          Comment s'est passée la séance ?
        </div>
        <div className="mb-6 text-[12px] text-agon-tx3">
          Évalue ton effort global (échelle Foster 1-10)
        </div>

        <div className="mb-7">
          <RpePicker value={selected} onChange={setSelected} />
        </div>

        {/* Actions */}
        <button
          onClick={handleSubmit}
          disabled={isPending || selected == null}
          className={cn(
            "min-h-11 w-full rounded-[6px] border-none py-[15px] font-[inherit] text-[14px] font-bold transition-colors duration-150",
            selected != null ? "cursor-pointer bg-agon-accent text-agon-ink" : "cursor-default bg-agon-s2 text-agon-tx3",
          )}
        >
          {isPending ? "Enregistrement…" : "Enregistrer"}
        </button>

        <button
          onClick={onClose}
          className="mt-3 w-full cursor-pointer border-none bg-transparent py-2.5 font-[inherit] text-[13px] text-agon-tx3"
        >
          Passer
        </button>
      </div>
    </>
  );
}
