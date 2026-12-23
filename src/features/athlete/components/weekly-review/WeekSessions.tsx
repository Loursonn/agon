import { useState } from "react";
import { cn } from "@/lib/utils";
import { addDays, fmtDay, type IsoDay } from "@shared/domain/dates";
import { CANCEL_REASON_LABEL, CANCEL_REASONS } from "@shared/domain/sessionState";
import { movedMeansDone, type WeekSession } from "@/api/sessionAnswers";
import { unansweredLabel } from "@/lib/weekly-review";
import { TYPE_COLOR } from "@/lib/peps";
import type { AnswerInput } from "@/features/athlete/hooks/useWeekSessions";

const DOW = ["L", "M", "M", "J", "V", "S", "D"];
const dayNum = (d: IsoDay) => String(Number(d.slice(8, 10)));
const weekday = (d: IsoDay) => fmtDay(d, { weekday: true });

function typeOf(s: WeekSession): { label: string; color: string } {
  if (s.kind === "workout") return { label: "Muscu", color: TYPE_COLOR.muscu };
  return s.specific ? { label: "Spécifique", color: TYPE_COLOR.hyrox } : { label: "Énergie", color: TYPE_COLOR.energie };
}

/** « Pas faite · Fatigue », « Faite le ven. 18 déc. », « Déplacée au mar. 22 déc. ». */
function answerLabel(s: WeekSession): string {
  if (s.answer === "missed") return `Pas faite${s.reason ? ` · ${CANCEL_REASON_LABEL[s.reason]}` : ""}`;
  if (s.answer === "moved" && s.movedTo) {
    return movedMeansDone(s.date, s.movedTo) ? `Faite le ${weekday(s.movedTo)}` : `Déplacée au ${weekday(s.movedTo)}`;
  }
  return "Faite";
}

const BTN = "h-12 min-w-0 flex-1 cursor-pointer rounded-xl border px-1 text-[14px] disabled:opacity-60";
const KICKER = "agon-mono text-[11px] uppercase tracking-[0.14em] text-agon-tx2";

function DayPicker({ label, start, selected, plannedDay, usable, onPick }: {
  label: string; start: IsoDay; selected: IsoDay | null; plannedDay: IsoDay; usable: (d: IsoDay) => boolean; onPick: (d: IsoDay) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className={KICKER}>{label}</span>
      <div className="flex gap-1.5">
        {DOW.map((l, i) => {
          const d = addDays(start, i);
          const on = selected === d;
          const planned = d === plannedDay;
          const ok = usable(d);
          return (
            <button key={d} type="button" disabled={!ok} aria-pressed={on}
              aria-label={planned ? `${weekday(d)}, jour prévu` : weekday(d)} onClick={() => onPick(d)}
              className={cn(
                "flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border text-[13px]",
                on ? "border-agon-accent bg-agon-accent font-semibold text-agon-ink" : "border-agon-brd bg-transparent text-agon-tx",
                planned && "border-dashed border-agon-tx3",
                ok ? "cursor-pointer" : "cursor-default text-agon-tx3",
                !ok && !planned && "opacity-50",
              )}>
              <span>{l}</span>
              <span className="agon-mono">{dayNum(d)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OpenCard({ s, week, today, busy, onAnswer }: {
  s: WeekSession; week: IsoDay; today: IsoDay; busy: boolean; onAnswer: (i: AnswerInput) => void;
}) {
  const [open, setOpen] = useState<"missed" | "moved" | null>(null);
  const [day, setDay] = useState<IsoDay | null>(null);
  const t = typeOf(s);
  const choice = (k: "missed" | "moved", label: string) => (
    <button type="button" disabled={busy} aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}
      className={cn(BTN, open === k ? "border-agon-accent bg-agon-accent-doux font-semibold text-agon-accent" : "border-agon-brd-l bg-transparent text-agon-tx")}>
      {label}
    </button>
  );
  return (
    <div role="group" aria-label={`${s.name}, ${weekday(s.date)}`} className="flex flex-col gap-3 rounded-xl border border-agon-brd bg-agon-s1 px-3.5 py-3.5">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="agon-mono rounded-full px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-agon-ink" style={{ background: t.color }}>{t.label}</span>
          <span className="agon-mono text-[12.5px] text-agon-tx2">{weekday(s.date)}</span>
        </div>
        <div className="text-[16px] font-semibold text-agon-tx [overflow-wrap:anywhere]">{s.name}</div>
      </div>
      <div className="flex gap-1.5">
        <button type="button" disabled={busy} onClick={() => onAnswer({ answer: "done" })} className={cn(BTN, "border-agon-brd-l bg-transparent text-agon-tx")}>Faite</button>
        {choice("missed", "Pas faite")}
        {choice("moved", "Déplacée")}
      </div>
      {open === "missed" && (
        <div role="group" aria-label="Pourquoi ?" className="flex flex-col gap-2">
          <span className="text-[13px] text-agon-tx2">Pourquoi ? Ton coach le verra.</span>
          <div className="flex flex-wrap gap-1.5">
            {CANCEL_REASONS.map((r) => (
              <button key={r} type="button" disabled={busy} onClick={() => onAnswer({ answer: "missed", reason: r })}
                className="h-11 cursor-pointer rounded-full border border-agon-brd-l bg-transparent px-3.5 text-[14px] text-agon-tx">
                {CANCEL_REASON_LABEL[r]}
              </button>
            ))}
          </div>
        </div>
      )}
      {open === "moved" && (
        <>
          <DayPicker label="Cette semaine : je l'ai faite le" start={week} selected={day} plannedDay={s.date}
            usable={(d) => d !== s.date && d <= today} onPick={setDay} />
          <DayPicker label="Semaine prochaine : je la ferai le" start={addDays(week, 7)} selected={day} plannedDay={s.date}
            usable={(d) => d >= today} onPick={setDay} />
          <button type="button" disabled={busy || !day} onClick={() => day && onAnswer({ answer: "moved", date: day })}
            className={cn("h-[52px] rounded-xl border-none text-[15px] font-semibold", day ? "cursor-pointer bg-agon-accent text-agon-ink" : "cursor-default bg-agon-s2 text-agon-tx3")}>
            {!day ? "Choisis un jour" : movedMeansDone(s.date, day) ? `Faite le ${weekday(day)}` : `Déplacer au ${weekday(day)}`}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * Bilan de la semaine, haut de « Ta semaine » : une carte par séance passée
 * restée sans réponse (faite, pas faite avec sa raison, déplacée). Une séance
 * répondue se replie ; « Changer » efface la réponse et rouvre les choix.
 */
export function WeekSessions({ week, today, sessions, unanswered, answer, pendingId }: {
  week: IsoDay;
  today: IsoDay;
  sessions: readonly WeekSession[];
  unanswered: number;
  answer: (s: WeekSession, i: AnswerInput) => void;
  pendingId: string | null;
}) {
  if (sessions.length === 0) return null;
  return (
    <div className="flex flex-col gap-2.5 pb-1">
      <div aria-live="polite" className="text-[15px] font-semibold text-agon-tx">
        {unanswered > 0 ? unansweredLabel(unanswered) : "Toutes tes séances ont une réponse"}
      </div>
      {sessions.map((s) => s.answer === null ? (
        <OpenCard key={s.id} s={s} week={week} today={today} busy={pendingId === s.id} onAnswer={(i) => answer(s, i)} />
      ) : (
        <div key={s.id} className="flex items-center gap-3 rounded-xl border border-agon-brd bg-agon-s1 py-2 pl-3.5 pr-1.5">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] text-agon-tx [overflow-wrap:anywhere]">{s.name}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="agon-mono text-[12.5px] text-agon-tx2">{weekday(s.date)}</span>
              <span className={cn("rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold",
                s.answer === "missed" ? "bg-agon-alerte-doux text-agon-alerte" : "bg-agon-succes-doux text-agon-succes")}>
                {answerLabel(s)}
              </span>
            </div>
          </div>
          <button type="button" disabled={pendingId === s.id} onClick={() => answer(s, { answer: "undo" })}
            aria-label={`Changer la réponse : ${s.name}`}
            className="h-11 flex-none cursor-pointer border-none bg-transparent px-2.5 text-[14px] text-agon-tx2 disabled:opacity-60">
            Changer
          </button>
        </div>
      ))}
    </div>
  );
}
