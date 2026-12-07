import { useState } from "react";
import { Link2, Unlink } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmtDay, fmtDayRange, toIsoDay } from "@shared/domain/dates";
import { usePlannedVsDone, usePlanLinkDecision } from "@/features/shared/hooks/usePlannedVsDone";
import { findPlanned, linkCandidates, weekOf } from "@/lib/manualPlanLink";
import { freeCard } from "@/lib/planningCard";
import type { DoneActivity, PlannedKind } from "@/lib/plannedVsDone";
import { cn } from "@/lib/utils";

/** Séance prévue à lier (énergie / spécifique / HYROX, ou muscu). */
export interface LinkablePlanned {
  kind: Extract<PlannedKind, "energy" | "workout">;
  id: string;
  /** Jour de la séance, "YYYY-MM-DD" ou "YYYYMMDD". */
  date: string;
  label: string;
}

const BTN = "h-[38px] cursor-pointer rounded-[10px] border px-4 text-[13px] font-semibold disabled:cursor-default disabled:opacity-60";

function ActivityLine({ a }: { a: DoneActivity }) {
  const c = freeCard(a, Date.now());
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="truncate text-[13px] font-semibold text-agon-tx">{c.title}</span>
      <span className="agon-mono text-[11.5px] text-agon-tx2">{c.startLabel} · {c.summary}</span>
      {/* « Garmin [modèle] » : obligatoire dès qu'une donnée Garmin s'affiche. */}
      {c.attribution && <span className="text-[11px] text-agon-tx3">{c.attribution}</span>}
    </div>
  );
}

/**
 * Coach : lier à la main une activité de montre à une séance prévue quand le
 * rattachement automatique a échoué, ou défaire un mauvais rattachement.
 * Même lien que le planning (`activity_plan_links`) : la séance passe
 * « Faite » partout (Retours, Planning, côté athlète).
 */
export function LinkActivityDialog({
  athleteId, planned, open, onOpenChange,
}: { athleteId: string; planned: LinkablePlanned; open: boolean; onOpenChange: (o: boolean) => void }) {
  const day = toIsoDay(planned.date) ?? planned.date;
  const { from, to } = weekOf(day);
  const week = usePlannedVsDone(open ? athleteId : undefined, from, to);
  const decide = usePlanLinkDecision(athleteId);
  const item = findPlanned(week.data, planned.kind, planned.id);
  const current = item?.activity ? item : null;
  const candidates = linkCandidates(week.data, planned.kind, planned.id);
  const busy = decide.isPending;

  const close = () => onOpenChange(false);

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent
        className="w-[calc(100vw-32px)] max-w-lg rounded-[16px] border border-agon-brd bg-agon-s1 text-agon-tx"
      >
        <DialogHeader>
          <DialogTitle className="agon-display text-[18px] font-medium tracking-[0.06em]">
            {current ? "Activité liée" : "Lier une activité"}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-agon-tx2">
            {planned.label} · {fmtDay(day, { weekday: true })}
          </DialogDescription>
        </DialogHeader>

        {week.isLoading ? (
          <p className="text-[13px] text-agon-tx3">Chargement des activités…</p>
        ) : week.isError ? (
          <p className="text-[13px] text-agon-tx2">Les activités de la semaine n’ont pas pu être chargées.</p>
        ) : current ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 rounded-[10px] border border-agon-brd bg-agon-bg px-3 py-2.5">
              <ActivityLine a={current.activity!} />
              <span className="flex-none text-[11px] font-semibold text-agon-succes">
                {current.linkStatus === "confirmed" ? "Liée" : "Proposée"}
              </span>
            </div>
            <p className="text-[12.5px] text-agon-tx2">
              Ce n’est pas la bonne ? Délie-la : elle redevient une activité libre et ne sera plus proposée pour cette séance.
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={close} disabled={busy} className={cn(BTN, "border-agon-brd-l bg-transparent text-agon-tx2")}>
                Fermer
              </button>
              <button
                type="button"
                disabled={busy || !current.linkId}
                onClick={() => decide.mutate({ type: "reject", linkId: current.linkId! }, { onSuccess: close })}
                className={cn(BTN, "inline-flex items-center justify-center gap-1.5 border-agon-brd-l bg-agon-s2 text-agon-tx")}
              >
                <Unlink size={14} />Délier
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-[12.5px] text-agon-tx2">
              Activités de la semaine ({fmtDayRange(from, to)}) : choisis celle qui correspond à la séance. Elle passera « Faite ».
            </p>
            {candidates.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-agon-brd px-3 py-4 text-center text-[13px] text-agon-tx3">
                Aucune activité de montre ou de fichier cette semaine.
              </p>
            ) : (
              <ul className="m-0 flex max-h-[50vh] list-none flex-col gap-2 overflow-y-auto p-0">
                {candidates.map(({ activity, proposedFor }) => (
                  <li key={activity.id} className="flex items-center gap-3 rounded-[10px] border border-agon-brd bg-agon-bg px-3 py-2.5">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <ActivityLine a={activity} />
                      {proposedFor && (
                        <span className="text-[11px] text-agon-alerte">Proposée pour « {proposedFor.label} »</span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        decide.mutate(
                          { type: "associate", activityId: activity.id, kind: planned.kind, plannedId: planned.id },
                          { onSuccess: close },
                        )
                      }
                      className={cn(BTN, "inline-flex flex-none items-center gap-1.5 border-transparent bg-agon-accent text-agon-ink")}
                    >
                      <Link2 size={14} />Lier
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex justify-end">
              <button type="button" onClick={close} disabled={busy} className={cn(BTN, "border-agon-brd-l bg-transparent text-agon-tx2")}>
                Annuler
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Petit bouton des cartes Retours : « Lier » sur une séance manquée,
 * « Liée » (pour délier) sur une séance rattachée en base.
 */
export function LinkActivityButton({
  athleteId, planned, linked, size = 9,
}: { athleteId: string | undefined; planned: LinkablePlanned; linked: boolean; size?: number }) {
  const [open, setOpen] = useState(false);
  if (!athleteId) return null;
  return (
    // Le dialogue est dans un portail : ses clics remontent quand même jusqu'à la carte (ouverture de l'activité).
    <span className="contents" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        title={linked ? "Activité de montre liée : voir ou délier" : "Lier une activité de montre à cette séance"}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        className="inline-flex flex-none cursor-pointer items-center gap-[3px] rounded-[4px] border border-agon-brd-l bg-transparent px-[5px] py-[1px] font-semibold text-agon-tx2 hover:text-agon-tx"
        style={{ fontSize: size }}
      >
        {linked ? <Unlink size={size + 1} /> : <Link2 size={size + 1} />}
        {linked ? "Délier" : "Lier"}
      </button>
      {open && <LinkActivityDialog athleteId={athleteId} planned={planned} open={open} onOpenChange={setOpen} />}
    </span>
  );
}
