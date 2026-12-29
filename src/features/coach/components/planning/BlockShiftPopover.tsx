/**
 * Accolade d'un bloc : clic pour le décaler d'une semaine avec ceux qui le
 * suivent (ou l'allonger s'il a commencé), sans glisser-déposer.
 */
import { useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { invalidateCycles, shiftCycles } from "@/api/cycles";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { planBlockShift, type GlanceBlock, type GlanceTree } from "@/lib/cycleGlance";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/Button";

const day = (d: string) => format(parseISO(d), "d MMM", { locale: fr });

export function BlockShiftPopover({ block, tree, athleteId, today, onOpen }: {
  block: GlanceBlock;
  tree: GlanceTree;
  athleteId: string;
  today: string;
  /** Ouvre le détail du bloc (tiroir). */
  onOpen: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [delta, setDelta] = useState<number | null>(null);
  const qc = useQueryClient();
  const isCycle = block.level === "cycle";
  const plan = (d: number) => planBlockShift(tree, block.id ?? "", d, today);
  const earlier = isCycle ? plan(-1) : null;
  const later = isCycle ? plan(1) : null;
  const preview = delta === null ? null : plan(delta);
  const reasons = [...new Set([earlier, later].flatMap((r) => (r && r.ok === false ? [r.reason] : [])))];
  const extend = later?.ok ? later.mode === "extend" : false;

  const shift = useMutation({
    mutationFn: shiftCycles,
    onSuccess: () => { toast.success("Bloc décalé"); setOpen(false); setDelta(null); },
    // Plusieurs écritures : on relit pour montrer ce qui est vraiment enregistré.
    onError: () => toast.error("Décalage incomplet : vérifie les dates des blocs, puis recommence."),
    onSettled: () => { void invalidateCycles(qc, athleteId); },
  });

  const moved = preview?.ok ? preview.cycles.find((c) => c.id === block.id) : null;

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setDelta(null); }}>
      <PopoverTrigger asChild>
        <button type="button" title={block.name} className="group flex min-h-10 w-full min-w-0 flex-col justify-end gap-1 text-center">
          <span className="w-full truncate px-1 text-agon-xs font-semibold text-agon-tx group-hover:text-agon-accent">{block.name}</span>
          <span className={cn("block h-2 w-full rounded-t-md border-x-2 border-t-2", isCycle ? "border-agon-alerte" : "border-agon-coach")} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 border-agon-brd bg-agon-s1 font-ui text-agon-tx">
        <div className="flex flex-col gap-agon-md">
          <div className="text-agon-sm font-bold">{block.name}</div>
          {preview?.ok && moved ? (
            <>
              <p className="text-agon-sm text-agon-tx2">
                Nouvelles dates : {day(moved.start)} au {day(moved.end)}.
                {preview.followers > 0 && ` ${preview.followers === 1 ? "Le bloc suivant se décale" : `Les ${preview.followers} blocs suivants se décalent`} aussi d'une semaine.`}
                {" "}Les séances déjà posées restent à leur date.
              </p>
              <div className="flex gap-agon-sm">
                <Button size="sm" disabled={shift.isPending} onClick={() => shift.mutate(preview)}>{shift.isPending ? "Décalage…" : "Décaler"}</Button>
                <Button size="sm" variant="ghost" disabled={shift.isPending} onClick={() => setDelta(null)}>Retour</Button>
              </div>
            </>
          ) : (
            <>
              {isCycle && (
                <div className="flex flex-col gap-agon-xs">
                  <div className="flex gap-agon-sm">
                    <Button size="sm" variant="secondary" disabled={!earlier?.ok} onClick={() => setDelta(-1)}>{extend ? "Raccourcir d'1 sem." : "1 sem. plus tôt"}</Button>
                    <Button size="sm" variant="secondary" disabled={!later?.ok} onClick={() => setDelta(1)}>{extend ? "Allonger d'1 sem." : "1 sem. plus tard"}</Button>
                  </div>
                  {extend && <p className="text-agon-xs text-agon-tx3">Bloc commencé : son début ne bouge plus.</p>}
                  {reasons.map((r) => <p key={r} className="text-agon-xs text-agon-tx3">{r}</p>)}
                </div>
              )}
              <Button size="sm" variant="link" className="self-start px-0" onClick={() => { setOpen(false); onOpen(); }}>Voir le détail du bloc</Button>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
