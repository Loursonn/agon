import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { WeightChart } from "@/components/athlete/StatsCharts";
import { listWeighIns } from "@/lib/weighIns";
import { parseNumberFr } from "@/lib/testEntry";

const kgText = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const dayText = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

/** Le poids, à un seul endroit : pesée du jour, courbe, dernières pesées et objectif. */
export function WeightSheet({ onClose }: { onClose: () => void }) {
  const { weightLog, weightMilestones, bodyWeight, nutritionStrategy, saveWeighIn, viewOnly } = useAthleteContext();
  const weighIns = listWeighIns(weightLog);
  const current = weighIns[0]?.kg ?? null;
  const target = nutritionStrategy?.target_weight || bodyWeight.target || null;
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const kg = parseNumberFr(value);
  const valid = kg != null && kg >= 20 && kg <= 300;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const ok = await saveWeighIn(kg).finally(() => setSaving(false));
    if (!ok) return;
    setValue("");
    if (navigator.onLine) toast.success("Pesée du jour enregistrée");
  };

  return (
    <Drawer open onOpenChange={(v) => !v && onClose()}>
      <DrawerContent aria-describedby={undefined} className="border-t-agon-brd bg-agon-s1 pb-8">
        <DrawerHeader className="px-5 pb-2 pt-4">
          <DrawerTitle className="text-[16px] font-semibold leading-none text-agon-tx">Mon poids</DrawerTitle>
        </DrawerHeader>
        <div className="mx-auto flex max-h-[75vh] w-full max-w-[720px] flex-col gap-4 overflow-y-auto px-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className={cn("agon-mono text-[36px] leading-none", current == null ? "text-agon-tx3" : "text-agon-tx")}>
                {current == null ? "—" : kgText(current)}{current != null && <span className="text-[13px] text-agon-tx2"> kg</span>}
              </div>
              <div className="mt-1.5 text-[12px] text-agon-tx3">{weighIns[0] ? `Dernière pesée le ${dayText(weighIns[0].date)}` : "Aucune pesée"}</div>
            </div>
            {target ? <div className="text-right text-[12px] text-agon-tx2">Objectif <span className="agon-mono text-[15px] text-agon-accent">{kgText(Number(target))} kg</span></div> : null}
          </div>

          {!viewOnly && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
              <input
                aria-label="Pesée du jour en kilos"
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Pesée du jour (kg)"
                className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-agon-brd bg-agon-s2 px-3.5 font-[inherit] text-[16px] text-agon-tx [outline:none]"
              />
              <button type="submit" disabled={!valid || saving} className="min-h-11 cursor-pointer rounded-[10px] border-none bg-agon-accent px-4 font-[inherit] text-[14px] font-semibold text-agon-ink disabled:cursor-default disabled:opacity-40">
                {saving ? "…" : "Enregistrer"}
              </button>
            </form>
          )}

          {weighIns.length > 0 && (
            <>
              <div className="rounded-[14px] border border-agon-brd bg-agon-s2 p-3.5">
                <WeightChart log={weightLog} milestones={weightMilestones} target={target} nutritionStrategy={nutritionStrategy} />
              </div>
              <div className="flex flex-col">
                {weighIns.slice(0, 5).map((w) => (
                  <div key={w.date} className="flex justify-between border-b border-agon-brd py-2 text-[13px] text-agon-tx2">
                    <span>{dayText(w.date)}</span><span className="agon-mono text-agon-tx">{kgText(w.kg)} kg</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
