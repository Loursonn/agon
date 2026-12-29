import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { ZoneBoundsBar } from "@/features/shared/components/zones/ZoneBoundsBar";
import { useSaveZoneModel } from "@/features/shared/hooks/useZoneModels";
import { sixZoneBounds } from "@shared/domain/zonePaces";
import { fmtDay, type IsoDay } from "@shared/domain/dates";

/**
 * Athlète réglé en 7 zones : montre l'avant et l'après, puis passe en 6 zones à
 * partir du jour choisi. Rien n'est automatique et les séances d'avant ce jour
 * gardent leurs zones (décision d'Hugo, 29/12/2026).
 */
export function SwitchToSixDialog({ athleteId, open, onOpenChange, before, fcmax, refs, today }: {
  athleteId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  before: readonly number[];
  fcmax: number | null;
  refs?: Readonly<Record<string, number>>;
  today: IsoDay;
}) {
  const save = useSaveZoneModel(athleteId);
  const [day, setDay] = useState<string>(today);
  const after = sixZoneBounds(fcmax);
  const validDay = /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today;

  async function apply() {
    if (!after || !validDay) return;
    try {
      await save.mutateAsync({ kind: "custom", bounds: after, validFrom: day as IsoDay });
      toast.success(`6 zones à partir du ${fmtDay(day, { year: true })}`);
      onOpenChange(false);
    } catch {
      toast.error("Zones non enregistrées");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Passer en 6 zones"
      description="Les séances faites avant le jour choisi gardent leurs zones actuelles."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={apply} disabled={!after || !validDay || save.isPending}>Passer en 6 zones</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-medium text-agon-tx">Avant : 7 zones</h3>
          <ZoneBoundsBar bounds={before} />
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-medium text-agon-tx">Après : 6 zones</h3>
          {after ? <ZoneBoundsBar bounds={after} refs={refs ?? {}} /> : <span className="text-[12px] text-agon-tx3">Renseigne la FC max pour calculer les 6 zones.</span>}
        </section>
        <label className="flex items-center gap-2 text-[13px] text-agon-tx2">
          À partir du
          <input
            type="date" value={day} min={today} onChange={(e) => setDay(e.target.value)}
            className="h-9 rounded-[8px] border border-agon-brd-l bg-agon-s2 px-2 text-[13px] text-agon-tx outline-none"
          />
        </label>
      </div>
    </Dialog>
  );
}
