import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { useEquipment } from "@/features/shared/hooks/useEquipment";
import { equipmentSummary } from "@/lib/equipment";
import { cn } from "@/lib/utils";
import { Dialog } from "@/ui/Dialog";
import { EquipmentPanel } from "./EquipmentPanel";
import { WeekTemplatePanel } from "./WeekTemplatePanel";

/**
 * Planning du coach : ouvre la semaine type et le matériel de l'athlète, ce qui
 * manque en premier. Le coach peut compléter à sa place.
 */
export function AvailabilityButton({ athleteId, className }: { athleteId: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border border-agon-brd-l bg-transparent px-3 font-[inherit] text-[12.5px] text-agon-tx2", className)}
      >
        <CalendarClock aria-hidden size={14} /> Dispos et matériel
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Dispos et matériel"
        description="Rempli par l'athlète dans son profil. Tu peux compléter à sa place."
      >
        <div className="flex flex-col gap-5">
          <section>
            <h3 className="m-0 mb-2 text-[14px] font-semibold text-agon-tx">Semaine type</h3>
            <WeekTemplatePanel athleteId={athleteId} />
          </section>
          <section>
            <h3 className="m-0 mb-2 text-[14px] font-semibold text-agon-tx">Matériel</h3>
            <EquipmentDigest athleteId={athleteId} />
            <EquipmentPanel athleteId={athleteId} />
          </section>
        </div>
      </Dialog>
    </>
  );
}

function EquipmentDigest({ athleteId }: { athleteId: string }) {
  const { data } = useEquipment(athleteId);
  if (!data?.length) return null;
  const s = equipmentSummary(data);
  const lines = [
    { label: "N'a pas", items: s.missing, tone: "text-agon-alerte" },
    { label: "A", items: s.has, tone: "text-agon-tx" },
    { label: "Non renseigné", items: s.unknown, tone: "text-agon-tx3" },
  ].filter((l) => l.items.length > 0);
  return (
    <dl className="m-0 mb-3 flex flex-col gap-1.5 text-[13px] leading-[1.45]">
      {lines.map((l) => (
        <div key={l.label} className="flex gap-3">
          <dt className="w-[96px] flex-none text-agon-tx3">{l.label}</dt>
          <dd className={cn("m-0 min-w-0", l.tone)}>{l.items.join(", ")}</dd>
        </div>
      ))}
      {s.other && (
        <div className="flex gap-3">
          <dt className="w-[96px] flex-none text-agon-tx3">Précision</dt>
          <dd className="m-0 min-w-0 text-agon-tx">{s.other}</dd>
        </div>
      )}
    </dl>
  );
}
