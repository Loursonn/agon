/**
 * Accueil coach › « Aujourd'hui » : tous les athlètes suivis, par groupe
 * d'urgence (`src/lib/todayGroups.ts`). Une ligne = séance du jour + wellness ;
 * dessous, un motif cliquable par signal (blessure, alerte, séance manquée ou
 * jamais clôturée).
 */
import { Check, ChevronRight } from "lucide-react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { C, alpha } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { localISO } from "@/lib/date";
import { rpeColor } from "@/lib/rpeScale";
import { TODAY_GROUP_LABEL, type TodayGroup, type TodayGroupKey, type TodayReason } from "@/lib/todayGroups";
import { SessionStatusBadge } from "@/features/shared/components/SessionStatusBadge";
import { LIGHT_LABEL } from "@/features/shared/components/WellnessLightBadge";
import type { SessionStatus, TodayAthlete } from "@/features/shared/hooks/useCoachDashboard";
import { WellnessNudgeButton } from "@/features/coach/components/notifications/WellnessNudgeButton";
import { NextAppointmentLine } from "@/features/coach/components/appointments/NextAppointment";
import type { Appointment } from "@/api/appointments";
import { Avatar, ELLIPSIS, KICK, PANEL, Pill, ROW_BTN, ROW_LINE } from "./homeUi";

const GROUP_COLOR: Record<TodayGroupKey, string> = {
  injury: C.rouge, alert: C.o, todo: C.ac, noWellness: C.tx3, ok: C.g,
};

/** Case de la séance : pleine (cochée) une fois commencée, en contour tant qu'elle est planifiée. */
function SessionBox({ status }: { status: SessionStatus }) {
  return status === "planned"
    ? <span aria-hidden className="size-5 flex-none rounded-[6px] border-[1.5px] border-agon-accent bg-agon-accent/[0.12]" />
    : (
      <span aria-hidden className="flex size-5 flex-none items-center justify-center rounded-[6px] bg-agon-accent">
        <Check size={13} strokeWidth={2.5} className="text-agon-ink" />
      </span>
    );
}

function WellnessBox({ score, color }: { score: number | null; color: string }) {
  const box = "agon-mono relative flex h-9 w-16 items-center justify-center overflow-hidden rounded-[8px] border text-[22px] leading-none";
  if (score == null) {
    return <span className={cn(box, "border-agon-sable/[0.12] bg-agon-sable/[0.04] text-agon-tx3")}>—</span>;
  }
  return (
    <span className={box} style={{ background: alpha(color, 0.14), borderColor: alpha(color, 0.45), color }}>
      {score}
      <span aria-hidden className="absolute bottom-0 left-0 h-[3px]" style={{ width: `${Math.max(0, Math.min(100, score))}%`, background: color }} />
    </span>
  );
}

function reasonView(r: TodayReason): { tag: string; color: string; text: string; tab: "planning" | "wellness" } {
  switch (r.kind) {
    case "injury":
      return { tag: "Blessé", color: C.rouge, text: `${r.day === localISO() ? "Aujourd’hui" : "Hier"} — ${r.note}`, tab: "wellness" };
    case "alert": {
      const red = r.level === "alerte";
      return { tag: r.light ? LIGHT_LABEL[r.light] : red ? "Alerte" : "À surveiller", color: red ? C.rouge : C.o, text: r.text, tab: "wellness" };
    }
    case "missed":
      return r.state === "to_confirm"
        ? { tag: "À confirmer", color: C.o, text: `${r.sessionName ?? "Séance"} — commencée hier, jamais validée`, tab: "planning" }
        : { tag: "Manqué", color: C.rouge, text: `${r.sessionName ?? "Séance"} — non réalisée hier`, tab: "planning" };
    case "unfinished": {
      const s = r.loggedSets > 1 ? "s" : "";
      return {
        tag: "À clôturer", color: C.ac, tab: "planning",
        text: `${r.sessionName} — ${format(parseISO(r.scheduledDate), "d MMM", { locale: fr })} · ${r.loggedSets} série${s} saisie${s}, jamais terminée`,
      };
    }
  }
}

function AthleteRow({ a, reasons, onOpen, next }: {
  a: TodayAthlete; reasons: TodayReason[]; onOpen: (path: string) => void;
  /** Prochain rendez-vous ; `null` = aucun, absent = pas encore lu ou sans objet (le coach lui-même). */
  next?: Appointment | null;
}) {
  const base = `/coach/athletes/${a.athleteId}`;
  return (
    <div className={ROW_LINE} data-testid="today-athlete">
      <button
        type="button"
        onClick={() => onOpen(`${base}/planning`)}
        className={cn(ROW_BTN, "flex-wrap gap-x-4 gap-y-2.5 px-[18px] py-3 text-agon-tx hover:bg-[rgba(255,255,255,0.02)] sm:flex-nowrap")}
      >
        <Avatar name={a.athleteName} color={a.wellnessScore != null ? a.wellnessColor : null} />
        <div className="min-w-0 flex-1 sm:w-[140px] sm:flex-none">
          <div className={cn(ELLIPSIS, "text-[14px] font-medium")}>{a.athleteName}</div>
          <div className="text-[11px] text-agon-tx3">{a.wellnessLabel ?? "—"}</div>
        </div>
        <div className="order-last flex w-full min-w-0 flex-col gap-[5px] sm:order-none sm:w-auto sm:flex-1">
          <span className={KICK}>Séance du jour</span>
          <div className="flex flex-col gap-1.5">
            {a.sessions.length === 0 ? (
              <span className="flex h-6 items-center gap-2">
                <span aria-hidden className="size-5 flex-none rounded-[6px] border-[1.5px] border-agon-tx3 bg-agon-pierre/[0.12]" />
                <span className="text-[13px] text-agon-tx3">Repos</span>
              </span>
            ) : a.sessions.map((s) => (
              <span key={s.id} className="flex h-6 min-w-0 items-center gap-2 whitespace-nowrap">
                <SessionBox status={s.status} />
                <span className="overflow-hidden text-ellipsis text-[13.5px] font-medium">{s.sessionName ?? "Séance"}</span>
                <SessionStatusBadge status={s.state} size="sm" />
                {s.rpeScore != null && <Pill color={rpeColor(s.rpeScore)}>RPE {s.rpeScore}</Pill>}
              </span>
            ))}
          </div>
        </div>
        <div className="flex min-w-[92px] flex-none flex-col items-end gap-[5px]">
          <span className={KICK}>Wellness</span>
          <WellnessBox score={a.wellnessScore} color={a.wellnessColor} />
          {!a.hasWellness && <WellnessNudgeButton athleteId={a.athleteId} firstName={a.athleteName?.split(" ")[0] ?? ""} inRow />}
        </div>
        <ChevronRight size={16} strokeWidth={1.5} className="flex-none text-agon-tx3" aria-hidden />
      </button>
      {next !== undefined && (
        <NextAppointmentLine next={next} athleteId={a.athleteId} athleteName={a.athleteName.split(" ")[0]} className="px-[18px] pb-2.5 sm:pl-[72px]" />
      )}
      {reasons.length > 0 && (
        <div className="flex flex-col gap-1.5 px-[18px] pb-3 sm:pl-[72px]">
          {reasons.map((r, i) => {
            const v = reasonView(r);
            return (
              <button
                key={i}
                type="button"
                onClick={() => onOpen(v.tab === "wellness" ? `${base}/suivi?view=wellness` : `${base}/planning`)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-[10px] border px-3 py-2 text-left text-agon-tx"
                style={{ background: alpha(v.color, 0.1), borderColor: alpha(v.color, 0.35) }}
              >
                <Pill color={v.color}>{v.tag}</Pill>
                <span className="min-w-0 flex-1 text-[12.5px] text-agon-tx2">{v.text}</span>
                <ChevronRight size={14} strokeWidth={1.5} className="flex-none text-agon-tx3" aria-hidden />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TodayAthletes({ groups, onOpen, nextOf }: {
  groups: TodayGroup<TodayAthlete>[]; onOpen: (path: string) => void;
  nextOf?: (athleteId: string) => Appointment | null | undefined;
}) {
  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => (
        <div key={g.key} role="group" aria-label={TODAY_GROUP_LABEL[g.key]} className="flex flex-col gap-2">
          <h3 className="agon-mono m-0 flex items-center gap-2 text-[11px] font-normal uppercase tracking-[0.12em] text-agon-tx2">
            <span aria-hidden className="size-2 flex-none rounded-full" style={{ background: GROUP_COLOR[g.key] }} />
            {TODAY_GROUP_LABEL[g.key]}
            <span className="text-agon-tx3">{g.rows.length}</span>
          </h3>
          <div className={PANEL} style={{ borderLeft: `3px solid ${GROUP_COLOR[g.key]}` }}>
            {g.rows.map((r) => <AthleteRow key={r.athlete.athleteId} a={r.athlete} reasons={r.reasons} onOpen={onOpen} next={nextOf?.(r.athlete.athleteId)} />)}
          </div>
        </div>
      ))}
    </div>
  );
}
