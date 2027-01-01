import { useMemo, useState } from "react";
import { eventStatusInput, isOutStatus, sessionDisplayStatus } from "@/lib/sessionStatus";
import { useAttendance } from "@/features/shared/hooks/useAttendance";
import { SessionStatusBadge } from "@/features/shared/components/SessionStatusBadge";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { coachSeancePath } from "@/lib/linkedActivity";
import { linkedWatchActivity, watchResultOf } from "@/lib/watchResult";
import { C, alpha } from "@/lib/theme";
import { TYPE_COLOR, dayTint } from "@/lib/peps";
import {
  useUnifiedCalendar, type UnifiedCalendarEvent,
} from "@/features/shared/hooks/useUnifiedCalendar";
import { useDayThemesRange } from "@/features/shared/hooks/useDayThemes";
import { useLoadWeeks } from "@/features/shared/hooks/useLoadWeeks";
import { useProgrammation } from "@/features/coach/components/programmation/hooks/useProgrammation";
import { indexDayThemesByDate } from "@/lib/dayTheme";
import { mondayOf } from "@/lib/trainingLoadWeek";
import { ratioZone, LOAD_PARAMS } from "@shared/domain/trainingLoad";
import { addDays, isIsoDay, localIsoDay } from "@shared/domain/dates";
import { weekOffsetFromToday } from "@/lib/weekValidation";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { CARD, Chevron, MONO, PhonePage, fmtDec, rowLine } from "./phoneUi";
import { CoachPhoneSessionSheet } from "./CoachPhoneSessionSheet";
import { PhoneLinkActivitySheet } from "./PhoneLinkActivity";
import type { LinkablePlanned } from "@/features/coach/components/retours/LinkActivityDialog";
import { isDone, labelOf, typeOf, usePhoneEventActions } from "./usePhoneEventActions";
import { useCurrentCycle } from "./CoachPhoneAthleteHeader";
import { CompetitionActions, type CompetitionActionTarget } from "@/features/shared/components/CompetitionActions";
import { cancelledByLabel } from "@shared/domain/competitions";
import { useAuth } from "@/hooks/useAuth";
import { AvailabilityButton } from "@/features/shared/components/availability/AvailabilityButton";
import { WeekDayBadge } from "@/features/shared/components/availability/WeekDayBadge";
import { useWeekDays } from "@/features/shared/hooks/useWeekDays";
import { templateDayOn, unavailableNotice } from "@/lib/weekTemplate";
import { useCreateTestSession } from "@/features/shared/hooks/useUnifiedCalendar";
import { PhoneTestPicker } from "./PhoneTestPicker";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { watchCardsOfDay } from "@/lib/planningCard";
import { useOpenLinkedActivity } from "@/features/coach/hooks/useOpenLinkedActivity";
import { EventFormPage } from "@/features/athlete/components/EventFormPage";
import type { Competition } from "@/types/planning";
import { useAthleteAppointments } from "@/features/shared/hooks/useAppointments";
import { appointmentsOn } from "@/lib/appointments";
import { DayAppointments } from "@/features/coach/components/appointments/DayAppointments";
import { AppointmentForm } from "@/features/coach/components/appointments/AppointmentForm";

const DOW = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const SHOWN: UnifiedCalendarEvent["type"][] = ["workout", "energy", "test", "competition", "free_activity"];

function StatTile({ label, value, unit, sub, color = C.tx }: { label: string; value: string; unit?: string; sub: string; color?: string }) {
  return (
    <div style={{ padding: "10px 12px", borderRadius: 12, background: C.s1, border: `1px solid ${C.brd}`, minWidth: 0 }}>
      <div style={{ fontSize: 11, color: C.tx3, whiteSpace: "nowrap" }}>{label}</div>
      <div style={{ whiteSpace: "nowrap" }}>
        <span style={{ ...MONO, fontSize: 20, color }}>{value}</span>
        {unit && <span style={{ ...MONO, fontSize: 10.5, color: C.tx3 }}> {unit}</span>}
      </div>
      <div style={{ fontSize: 10.5, color: C.tx2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</div>
    </div>
  );
}

/**
 * Planning d'un athlète sur téléphone (planche CoachPhonePlanning) : une
 * semaine, 3 chiffres (séances, course, ratio de charge), une ligne par jour ;
 * toucher une séance ouvre la feuille Déplacer / Modifier ; toucher une
 * compétition ouvre Annuler / Rétablir / Supprimer.
 */
export default function CoachPhonePlanning() {
  const { athleteId = "" } = useParams<{ athleteId: string }>();
  const today = localIsoDay();
  // `?week=AAAA-MM-JJ` (clic sur une notification) : ouvre la semaine de ce jour-là.
  const loc = useLocation();
  const [offset, setOffset] = useState(() => {
    const w = new URLSearchParams(loc.search).get("week");
    return w && isIsoDay(w) ? weekOffsetFromToday(w, today) : 0;
  });
  const monday = addDays(mondayOf(today), offset * 7);
  const sunday = addDays(monday, 6);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday]);

  const cal = useUnifiedCalendar(athleteId, { start: monday, end: sunday });
  const { data: weekTemplate } = useWeekDays(athleteId);
  const { data: appointments = [] } = useAthleteAppointments(athleteId);
  const themes = useDayThemesRange(athleteId, monday, sunday);
  const themeByDay = useMemo(() => indexDayThemesByDate(themes.data), [themes.data]);
  const load = useLoadWeeks(athleteId, monday, 2);
  const { cycle, weeks } = useCurrentCycle(athleteId, monday);
  const cycleWeek = useMemo(() => {
    const i = weeks.findIndex((w) => w.start_date <= addDays(monday, 3) && addDays(monday, 3) <= w.end_date);
    return i >= 0 ? i + 1 : null;
  }, [weeks, monday]);

  const [selected, setSelected] = useState<UnifiedCalendarEvent | null>(null);
  const [addDay, setAddDay] = useState<string | null>(null);
  const [compSel, setCompSel] = useState<UnifiedCalendarEvent | null>(null);
  const [compEdit, setCompEdit] = useState<Competition | null>(null);

  const events = useMemo(
    () => (cal.data ?? []).filter((e) => SHOWN.includes(e.type) && e.status !== "skipped"),
    [cal.data],
  );
  const byDay = useMemo(() => {
    const m: Record<string, UnifiedCalendarEvent[]> = {};
    for (const e of events) (m[e.date] ??= []).push(e);
    return m;
  }, [events]);
  const busyDays = useMemo(() => new Set(Object.keys(byDay)), [byDay]);

  // ── Chiffres de la semaine (charge YOXX) ───────────────────────────────────
  const cur = load.data?.weeks[load.data.weeks.length - 1] ?? null;
  const prev = load.data && load.data.weeks.length > 1 ? load.data.weeks[load.data.weeks.length - 2] : null;
  const nPrev = prev ? prev.sessions.filter((s) => s.planned !== null || s.done !== null).length : null;
  const zone = ratioZone(cur?.ratio ?? null);
  const [lo, hi] = LOAD_PARAMS.acwrZone;

  const close = () => setSelected(null);
  const { actionsFor, pending, assign, coachId } = usePhoneEventActions(athleteId, close);
  // Séance liée à une activité de montre : le clic ouvre l'activité réalisée.
  const { data: watchWeek } = usePlannedVsDone(athleteId, monday, sunday);
  const watchCards = useMemo(() => (watchWeek ?? []).flatMap((d) => watchCardsOfDay(d, Date.now())), [watchWeek]);
  // Statut commun (src/lib/sessionStatus.ts) ; la montre seule donne « À confirmer » (endurance).
  const watchDoneIds = useMemo(() => new Set((watchWeek ?? []).flatMap((d) => d.planned.filter((p) => p.activity).map((p) => p.id))), [watchWeek]);
  const statusOf = (e: UnifiedCalendarEvent) => sessionDisplayStatus({ ...eventStatusInput(e), watch_run: watchDoneIds.has(e.id) ? true : null }, today);
  const { attendance } = useAttendance(athleteId, monday, sunday);
  const weekSessions = events.filter((e) => (e.type === "workout" || e.type === "energy") && !isOutStatus(statusOf(e)));
  const nSessions = weekSessions.length;
  const openLinked = useOpenLinkedActivity(athleteId, "Planning");
  const navigateTo = useNavigate();
  // Muscu faite avec une montre : la feuille montre d'abord le résultat de la montre.
  const watchOf = (e: UnifiedCalendarEvent) => {
    if (e.type !== "workout") return null;
    const a = linkedWatchActivity(watchWeek?.find((d) => d.date === e.date), "workout", e.id);
    return a ? {
      result: watchResultOf(a),
      open: () => navigateTo(coachSeancePath(athleteId, a.id), { state: { back: { to: loc.pathname + loc.search, label: "Planning" } } }),
    } : null;
  };
  const [linking, setLinking] = useState<LinkablePlanned | null>(null);
  const createTest = useCreateTestSession();

  const weekTitle = cycle && cycleWeek ? `Semaine ${cycleWeek}` : offset === 0 ? "Cette semaine" : `Semaine du ${Number(monday.slice(8))}`;
  const range = `${Number(monday.slice(8))} → ${new Date(sunday + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
  const navBtn: React.CSSProperties = { background: "none", border: "none", padding: 8, cursor: "pointer", display: "flex" };

  return (
    <PhonePage gap={10} style={{ paddingTop: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 34 }}>
        <button type="button" aria-label="Semaine précédente" style={navBtn} onClick={() => setOffset((o) => o - 1)}><Chevron dir="left" color={C.tx2} size={20} /></button>
        <button type="button" onClick={() => setOffset(0)} style={{ textAlign: "center", background: "none", border: "none", color: C.tx, fontFamily: "inherit", cursor: "pointer" }}>
          <div style={{ fontSize: 14, fontWeight: 500 }}>{weekTitle}</div>
          <div style={{ ...MONO, fontSize: 11, color: C.tx3 }}>{range}</div>
        </button>
        <button type="button" aria-label="Semaine suivante" style={navBtn} onClick={() => setOffset((o) => o + 1)}><Chevron color={C.tx2} size={20} /></button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        <StatTile label="Faites" value={attendance && attendance.due > 0 ? `${attendance.done}/${attendance.due}` : "—"} sub={`${nSessions} prévue${nSessions > 1 ? "s" : ""}${nPrev != null ? ` · ${nSessions - nPrev >= 0 ? "+" : ""}${nSessions - nPrev}` : ""}`} />
        <StatTile label="Course" value={cur ? fmtDec(cur.km.total, 0) : "—"} unit="km" sub={cur?.kmVariationPct != null ? `${cur.kmVariationPct >= 0 ? "+" : ""}${Math.round(cur.kmVariationPct)} % vs sem. préc.` : "—"} />
        <StatTile label="Ratio charge" value={cur?.ratio != null ? fmtDec(cur.ratio, 2) : "—"} sub={`zone ${fmtDec(lo, 1)}–${fmtDec(hi, 1)}`} color={zone === "in" ? C.g : zone ? C.o : C.tx} />
      </div>

      <AvailabilityButton athleteId={athleteId} className="min-h-11 justify-center" />

      {cal.isError && <div style={{ fontSize: 12, color: C.o }}>Planning : lecture impossible.</div>}

      {days.map((d, i) => {
        const list = byDay[d] ?? [];
        const tint = dayTint(themeByDay[d]);
        const isToday = d === today;
        return (
          <div key={d} style={{ display: "flex", gap: 10, alignItems: "stretch" }}>
            <div style={{ width: 44, flex: "none", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, paddingTop: 4 }}>
              <span style={{ fontSize: 11, color: isToday ? C.ac : C.tx3 }}>{DOW[i]}</span>
              <span style={{ ...MONO, fontSize: 18, color: isToday ? C.ac : C.tx }}>{Number(d.slice(8))}</span>
              {tint && <span aria-hidden style={{ width: 8, height: 8, borderRadius: "50%", background: tint, marginTop: 3 }} />}
            </div>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              <WeekDayBadge day={templateDayOn(weekTemplate, d, today)} />
              <DayAppointments list={appointmentsOn(appointments, d)} />
              {list.length === 0 ? (
                d >= today ? (
                  <button type="button" onClick={() => setAddDay(d)} style={{
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: 46, borderRadius: 12,
                    border: `1px solid ${C.brdL}`, color: C.tx, fontSize: 13, background: "transparent", fontFamily: "inherit", cursor: "pointer",
                  }}>+ Ajouter</button>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", height: 46, padding: "0 14px", borderRadius: 12, background: C.s1, color: C.tx3, fontSize: 13 }}>Repos</div>
                )
              ) : list.map((e) => {
                const col = TYPE_COLOR[typeOf(e)];
                const sel = selected?.id === e.id;
                const st = e.type === "workout" || e.type === "energy" ? statusOf(e) : undefined;
                const clickable = e.type !== "free_activity";
                const cancelled = e.status === "cancelled";
                return (
                  <button
                    key={`${e.type}-${e.id}`}
                    type="button"
                    disabled={!clickable}
                    onClick={() => (e.type === "competition" ? setCompSel(e) : openLinked(e, { cards: watchCards }) || setSelected(e))}
                    style={{
                      position: "relative", display: "flex", alignItems: "center", gap: 10, padding: "10px 10px 10px 14px", borderRadius: 12,
                      background: alpha(col, sel ? 0.15 : 0.08), border: `1px ${cancelled ? "dashed" : "solid"} ${sel ? col : alpha(col, 0.27)}`, overflow: "hidden",
                      textAlign: "left", color: C.tx, fontFamily: "inherit", cursor: clickable ? "pointer" : "default", width: "100%",
                      ...(cancelled ? { opacity: 0.6 } : {}),
                    }}
                  >
                    <span aria-hidden style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, background: col }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ ...MONO, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: col }}>{labelOf(e)}</div>
                      <div style={{ fontSize: 13.5, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textDecoration: cancelled ? "line-through" : undefined }}>{e.title}</div>
                      {(st || e.rpe != null) && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                          {st && <SessionStatusBadge status={st} size="sm" />}
                          {e.rpe != null && <span style={{ ...MONO, fontSize: 11, color: C.tx3 }}>RPE {e.rpe}</span>}
                        </div>
                      )}
                    </div>
                    {clickable && <Chevron />}
                  </button>
                );
              })}
              {/* Plusieurs séances par jour, comme sur ordinateur : l'ajout reste possible sur un jour déjà occupé. */}
              {list.length > 0 && d >= today && (
                <button type="button" aria-label={`Ajouter une séance le ${new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" })}`} onClick={() => setAddDay(d)} style={{
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: 44, borderRadius: 12,
                  border: `1px dashed ${C.brdL}`, color: C.tx2, fontSize: 13, background: "transparent", fontFamily: "inherit", cursor: "pointer",
                }}>+ Ajouter</button>
              )}
            </div>
          </div>
        );
      })}

      {selected && (
        <CoachPhoneSessionSheet
          session={{ title: selected.title, date: selected.date, typeLabel: labelOf(selected), color: TYPE_COLOR[typeOf(selected)], locked: isDone(selected) }}
          weekMonday={monday}
          busyDays={busyDays}
          today={today}
          actions={{
            ...actionsFor(selected),
            ...(watchOf(selected) ? { watch: watchOf(selected) } : {}),
            ...((selected.type === "workout" || selected.type === "energy") && statusOf(selected) === "missed"
              ? { onLink: () => { setLinking({ kind: selected.type as "workout" | "energy", id: selected.id, date: selected.date, label: selected.title }); close(); } }
              : {}),
          }}
          pending={pending}
          onClose={close}
        />
      )}

      {linking && <PhoneLinkActivitySheet athleteId={athleteId} planned={linking} onClose={() => setLinking(null)} />}

      {compSel && (
        <CompetitionSheet
          event={compSel}
          onClose={() => setCompSel(null)}
          onEdit={() => { setCompEdit(compSel.raw as unknown as Competition); setCompSel(null); }}
        />
      )}

      {compEdit && (
        <EventFormPage
          athleteId={compEdit.athlete_id}
          coachId={compEdit.coach_id}
          coachName={null}
          existing={compEdit}
          onClose={() => setCompEdit(null)}
        />
      )}

      {addDay && <AddSessionSheet notice={unavailableNotice(templateDayOn(weekTemplate, addDay, today))} athleteId={athleteId} coachId={coachId} date={addDay} onClose={() => setAddDay(null)} onAdd={(s) => assign.mutate(
        { sessionId: s.id, sessionName: s.name, athleteId, coachId, date: addDay }, { onSuccess: () => setAddDay(null) },
      )} onAddTest={(t) => createTest.mutate(
        { athleteId, coachId, title: t.title, type: t.type, date: addDay }, { onSuccess: () => setAddDay(null) },
      )} pending={assign.isPending || createTest.isPending} />}
    </PhonePage>
  );
}

/** Compétition touchée dans le planning : modifier, annuler (reste barrée), rétablir, supprimer. */
function CompetitionSheet({ event, onClose, onEdit }: { event: UnifiedCalendarEvent; onClose: () => void; onEdit: () => void }) {
  const { user } = useAuth();
  const raw = (event.raw ?? {}) as Partial<CompetitionActionTarget> & { cancelled_by?: string | null; location?: string | null };
  const comp: CompetitionActionTarget = {
    id: event.id, athlete_id: String(raw.athlete_id ?? ""), name: event.title, cancelled_at: raw.cancelled_at ?? null,
  };
  const by = comp.cancelled_at ? cancelledByLabel({ cancelled_by: raw.cancelled_by, athlete_id: comp.athlete_id }, user?.id) : "";
  return (
    <Drawer open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DrawerContent style={{ background: C.s1, borderColor: C.brdL, color: C.tx }}>
        <div style={{ padding: "6px 16px calc(18px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ ...MONO, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: comp.cancelled_at ? C.tx3 : TYPE_COLOR.competition }}>
            {comp.cancelled_at ? `Annulée${by ? ` ${by}` : ""}` : "Compétition"}
          </div>
          <DrawerTitle style={{ fontSize: 17, fontWeight: 500, margin: 0, textDecoration: comp.cancelled_at ? "line-through" : undefined }}>{event.title}</DrawerTitle>
          <DrawerDescription style={{ fontSize: 12.5, color: C.tx2, margin: 0 }}>
            {new Date(event.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
            {raw.location ? ` · ${raw.location}` : ""}
          </DrawerDescription>
          <CompetitionActions comp={comp} onDone={onClose} onEdit={event.raw ? onEdit : undefined} className="mt-1" />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** « Ajouter » un jour vide : une séance du programme de l'athlète, ou un test de la banque. */
function AddSessionSheet({ notice, athleteId, coachId, date, onAdd, onAddTest, onClose, pending }: {
  /** Jour indisponible dans la semaine type. */
  notice: string | null;
  athleteId: string; coachId: string; date: string; pending: boolean; onClose: () => void;
  onAdd: (s: { id: string; name: string }) => void;
  onAddTest: (t: { title: string; type: string }) => void;
}) {
  const { data: allProg = [], isLoading } = useProgrammation(athleteId);
  // Séances archivées : plus proposées
  const prog = useMemo(() => allProg.filter((s) => !s.archived_at), [allProg]);
  const navigate = useNavigate();
  // Pas de rendez-vous avec soi-même (coach qui s'entraîne aussi).
  const canMeet = useAuth().user?.id !== athleteId;
  const [mode, setMode] = useState<"seance" | "test" | "rdv">("seance");
  return (
    <Drawer open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DrawerContent style={{ background: C.s1, borderColor: C.brdL, color: C.tx }}>
        <div style={{ padding: "6px 16px calc(18px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 10, maxHeight: mode === "rdv" ? "88dvh" : "70vh", overflowY: "auto" }}>
          <DrawerTitle style={{ fontSize: 15, fontWeight: 500, margin: 0 }}>
            Ajouter le {new Date(date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
          </DrawerTitle>
          <DrawerDescription style={{ fontSize: 12, color: C.tx3, margin: 0 }}>
            {mode === "seance" ? "Une séance de musculation de son programme." : mode === "rdv" ? "Ton athlète répond depuis son téléphone." : "Un test de ta banque, rangé par dominante."}
          </DrawerDescription>
          {notice && <div role="note" style={{ fontSize: 12.5, color: C.o }}>{notice}</div>}
          <div role="tablist" aria-label="Type" style={{ display: "flex", gap: 6 }}>
            {([["seance", "Séance"], ["test", "Test"], ...(canMeet ? [["rdv", "Rendez-vous"] as const] : [])] as const).map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => setMode(k)} style={{
                flex: 1, height: 36, borderRadius: 10, fontFamily: "inherit", fontSize: 13, cursor: "pointer",
                border: `1px solid ${mode === k ? C.ac : C.brdL}`, background: mode === k ? alpha(C.ac, 0.12) : "transparent",
                color: mode === k ? C.tx : C.tx2, fontWeight: mode === k ? 500 : 400,
              }}>{l}</button>
            ))}
          </div>
          {mode === "rdv" ? (
            <AppointmentForm athleteId={athleteId} day={date} onDone={onClose} />
          ) : mode === "test" ? (
            <PhoneTestPicker coachId={coachId} athleteId={athleteId} date={date} pending={pending} onPick={onAddTest} />
          ) : isLoading ? null : prog.length === 0 ? (
            <div style={{ fontSize: 13, color: C.tx2 }}>Aucune séance dans son programme.</div>
          ) : (
            <div style={{ ...CARD, padding: "2px 14px", background: C.bg }}>
              {prog.map((s, i) => (
                <button key={s.id} type="button" disabled={pending} onClick={() => onAdd({ id: s.id, name: s.name })} style={{
                  display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "12px 0", background: "none", border: "none",
                  boxShadow: rowLine(i), color: C.tx, fontFamily: "inherit", fontSize: 14, textAlign: "left", cursor: "pointer",
                }}>
                  <span aria-hidden style={{ width: 7, height: 7, borderRadius: 2, background: TYPE_COLOR.muscu }} />
                  <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
                  <span style={{ fontSize: 12, color: C.ac }}>Ajouter</span>
                </button>
              ))}
            </div>
          )}
          {mode === "seance" && <button type="button" onClick={() => navigate(`/coach/athletes/${athleteId}/programmation`)} style={{ alignSelf: "flex-start", background: "none", border: "none", padding: 0, color: C.ac, fontSize: 13, fontFamily: "inherit", cursor: "pointer" }}>
            Créer une séance ›
          </button>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
