import { C, alpha } from "@/lib/theme";
import { CompetitionDayCard } from "@/features/athlete/components/CompetitionDayCard";
import { DOW_SHORT_FR } from "@/features/athlete/components/program/programConstants";
import { DayFiches } from "@/features/shared/components/fiches/DayFiches";
import { type DayThemeLike, dayThemeFullLabel, isDayThemeEmpty } from "@/lib/dayTheme";
import { DayThemePill } from "@/features/shared/components/DayThemePill";
import { FreeActivityChip } from "@/features/athlete/components/program/FreeActivityChip";
import type { FreeSession } from "@/features/shared/types/athlete";
import { MONO } from "@/features/shared/components/seance/seanceUi";
import type { PlannedVsDoneDay } from "@/lib/plannedVsDone";
import { CalendarClock, CalendarPlus, Plus, Trophy } from "lucide-react";
import type { ScheduledDoc } from "@/features/shared/hooks/fiches/useDocSchedule";
import { SessionChip } from "@/features/athlete/components/program/SessionChip";
import { TYPE_COLOR } from "@/lib/peps";
import { TestChip } from "@/features/athlete/components/program/TestChip";
import { AppointmentCard } from "@/features/shared/components/appointments/appointmentUi";
import type { Appointment } from "@/api/appointments";
import { openAppointment } from "@/lib/appointmentWindow";
import { ShareSessionButton } from "@/features/athlete/components/share/ShareSessionButton";
import { WatchCard } from "@/features/shared/components/planning/WatchCard";
import type { WeekDay, WeekSession } from "@/features/shared/hooks/useActivePlan";
import { haptic } from "@/features/athlete/components/program/programUtils";
import { LIFE_EVENT_LABEL, type LifeEventKind } from "@/types/planning";
import type { WeekTemplateDay } from "@/lib/weekTemplate";
import { useState, type ReactNode } from "react";
import { standsAlone, watchCardsOfDay } from "@/lib/planningCard";

// ── Day row ───────────────────────────────────────────────────────────────────

export function DayRow({
  day, today, onSessionPress, onReschedule, onStart, onTestPress,
  freeActivities, onAddActivity, onEditActivity, onAddCompetition, onAddEvent, onBookCoach, viewOnly,
  dayTheme, dayFiches = [], watch, vertical = false, chainTags, weekTemplate, appointments = [],
}: {
  /** Appels avec le coach ce jour-là. */
  appointments?: Appointment[];
  /** Séances enchaînées : étiquette par séance (id de la séance), « Enchaînement · 1/2 ». */
  chainTags?: Map<string, string>;
  day: WeekDay;
  today: string;
  onSessionPress: (s: WeekSession) => void;
  onReschedule: (s: WeekSession) => void;
  onStart?: (s: WeekSession) => void;
  onTestPress: (id: string) => void;
  freeActivities: FreeSession[];
  onAddActivity: (date: string) => void;
  onEditActivity: (f: FreeSession) => void;
  /** null = l'athlète n'a pas de coach (compétition impossible à rattacher) */
  onAddCompetition: ((date: string) => void) | null;
  /** Événement (kiné, rendez-vous…) : jamais compté comme séance faite. */
  onAddEvent?: (date: string) => void;
  /** Rendez-vous avec le coach ; null = rien à réserver (voir useBookCoach). Jamais un jour passé. */
  onBookCoach?: ((date: string) => void) | null;
  viewOnly: boolean;
  dayTheme?: DayThemeLike | null;
  /** Fiches posées sur ce jour par un pro du staff ou le coach */
  dayFiches?: ScheduledDoc[];
  /** Montre (P34) : prévu / réalisé / libre du jour. */
  watch?: { day: PlannedVsDoneDay | undefined; athleteId: string; now: number };
  /** Ordinateur (planche AthOrdiAProgramme) : une colonne par jour, date en tête. */
  vertical?: boolean;
  /** Semaine type : seul un jour indisponible chaque semaine s'affiche. */
  weekTemplate?: WeekTemplateDay | null;
}) {
  const isToday = day.date === today;
  const isPast  = day.date < today;
  const d       = new Date(day.date + "T12:00:00");
  const dateNum = d.getDate();
  // Une compétition annulée reste affichée, barrée, mais ne fait pas un jour de compétition.
  const activeComps = day.competitions.filter((c) => !c.cancelled);
  const cancelledComps = day.competitions.filter((c) => c.cancelled);
  const isCompDay = activeComps.length > 0;
  // Une séance rattachée à une activité de montre devient sa carte (jamais deux cartes).
  const watchCards = watch ? watchCardsOfDay(watch.day, watch.now) : [];
  const linkedCard = new Map(watchCards.filter((c) => c.planned).map((c) => [`${c.planned!.kind}:${c.planned!.id}`, c]));
  const freeWatch = watchCards.filter(standsAlone);
  const watchCard = (c: (typeof watchCards)[number]) => (
    <WatchCard key={c.key} card={c} day={watch!.day} athleteId={watch!.athleteId} narrow={vertical} seancePath={(id) => `/athlete/program/activity/${id}`} />
  );
  const canBook = !!onBookCoach && !isPast;
  const [showAdd, setShowAdd] = useState(false);
  const isEmpty = day.sessions.length === 0 && day.tests.length === 0 && freeActivities.length === 0 && dayFiches.length === 0 && freeWatch.length === 0;

  return (
    <div style={vertical
      ? { display: "flex", flexDirection: "column", gap: 8, minWidth: 0, padding: 8, borderRadius: 14, minHeight: 220, background: isToday ? alpha(C.ac, 0.05) : "transparent", border: `1px solid ${isToday ? alpha(C.ac, 0.45) : C.brd}` }
      : { display: "flex", gap: 10, alignItems: "flex-start" }}>
      {/* Colonne du jour : « Jeu / 5 », pleine en or aujourd'hui ; « + » ouvre l'ajout */}
      <div style={vertical
        ? { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }
        : { width: 40, flex: "none", display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
        <div
          aria-hidden
          style={{
            width: 40, height: 44, borderRadius: 10,
            background: isToday ? C.ac : "transparent",
            color: isToday ? C.bg : isPast ? C.tx3 : C.tx,
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1,
          }}
        >
          <span style={{ ...MONO, fontSize: 9.5, letterSpacing: "0.08em", textTransform: "uppercase", color: isToday ? C.bg : C.tx3 }}>{DOW_SHORT_FR[day.dow]}</span>
          <span style={{ ...MONO, fontSize: 16 }}>{dateNum}</span>
        </div>
        {!viewOnly && (
          <button
            type="button"
            aria-expanded={showAdd}
            aria-label={`Ajouter le ${DOW_SHORT_FR[day.dow].toLowerCase()}. ${dateNum} : entraînement libre, événement${canBook ? ", compétition ou rendez-vous avec le coach" : " ou compétition"}`}
            onClick={() => { haptic(); setShowAdd((v) => !v); }}
            style={{ width: 28, height: 24, borderRadius: 8, border: "1px solid " + (showAdd ? C.ac : C.brd), background: "transparent", color: showAdd ? C.ac : C.tx3, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}
          >
            <Plus size={12} />
          </button>
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {(isToday || !isDayThemeEmpty(dayTheme)) && (
          <div style={{ display: "flex", flexWrap: vertical ? "wrap" : undefined, alignItems: "center", gap: vertical ? 4 : 8, minHeight: 16 }}>
            {isToday && <span style={{ ...MONO, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: C.ac }}>Aujourd’hui</span>}
            {!isDayThemeEmpty(dayTheme) && <DayThemePill theme={dayTheme} title={dayThemeFullLabel(dayTheme)} />}
          </div>
        )}

        {/* Jour de compétition — en tête, séances éventuelles dessous */}
        {isCompDay && activeComps.map(c => (
          <CompetitionDayCard key={c.id} competition={c} viewOnly={viewOnly} compact={vertical} />
        ))}
        {cancelledComps.map((c) => (
          <div key={c.id} style={{
            display: "flex", flexDirection: vertical ? "column" : "row", alignItems: vertical ? "flex-start" : "center", gap: vertical ? 3 : 8,
            padding: vertical ? "7px 8px" : "7px 10px", borderRadius: 10, fontSize: 12.5, color: C.tx3, minWidth: 0,
            border: `1px dashed ${C.brdL}`,
          }}>
            <span style={{ ...MONO, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", flex: "none" }}>Annulée</span>
            <span title={c.name} style={{ minWidth: 0, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textDecoration: "line-through" }}>{c.name}</span>
          </div>
        ))}

        {/* Événements de vie (vacances, stage, examen…) : « Indisponible » si l'athlète ne peut pas s'entraîner. */}
        {(day.lifeEvents ?? []).map((e) => (
          <div key={e.id} style={{
            display: "flex", flexDirection: vertical ? "column" : "row", alignItems: vertical ? "flex-start" : "center", gap: vertical ? 3 : 8,
            padding: vertical ? "7px 8px" : "7px 10px", borderRadius: 10, fontSize: 12.5, color: C.tx2, minWidth: 0,
            border: `1px dashed ${e.unavailable ? alpha(C.o, 0.5) : C.brdL}`,
            background: e.unavailable ? `repeating-linear-gradient(135deg, ${alpha(C.o, 0.08)} 0 6px, transparent 6px 12px)` : "transparent",
          }}>
            {e.unavailable
              ? <span style={{ ...MONO, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: C.o, flex: "none" }}>Indisponible</span>
              : (e.kind === "soin" || e.kind === "rdv") && <span style={{ ...MONO, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: C.tx3, flex: "none" }}>{LIFE_EVENT_LABEL[e.kind as LifeEventKind]}</span>}
            <span title={e.title} style={{ minWidth: 0, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.title}</span>
          </div>
        ))}

        {weekTemplate && !weekTemplate.available && (
          <div style={{
            display: "flex", flexDirection: vertical ? "column" : "row", alignItems: vertical ? "flex-start" : "center", gap: vertical ? 3 : 8,
            padding: vertical ? "7px 8px" : "7px 10px", borderRadius: 10, fontSize: 12.5, color: C.tx2, minWidth: 0,
            border: `1px dashed ${alpha(C.o, 0.5)}`,
            background: `repeating-linear-gradient(135deg, ${alpha(C.o, 0.08)} 0 6px, transparent 6px 12px)`,
          }}>
            <span style={{ ...MONO, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: C.o, flex: "none" }}>Indisponible</span>
            <span style={{ minWidth: 0, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{weekTemplate.note ?? "Chaque semaine"}</span>
          </div>
        )}

        {appointments.map((a) => (
          <AppointmentCard key={a.id} a={a} stacked={vertical} onOpen={viewOnly ? undefined : () => { haptic(); openAppointment(a.id); }} />
        ))}

        {day.sessions.map(s => {
          const c = linkedCard.get(`${s.kind}:${s.id}`);
          const tag = chainTags?.get(s.id);
          const tagged = (node: ReactNode) => !tag ? node : (
            <div key={s.id} style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
              <span style={{ ...MONO, fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", color: C.tx2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tag}</span>
              {node}
            </div>
          );
          return tagged(c ? (
            // Séance faite avec la montre : la carte de la montre remplace la carte prévue ;
            // l'icône de partage reste en haut à droite (la ligne des pastilles est à gauche).
            // En colonne étroite, l'icône passe dessous : en haut, elle cachait les pastilles.
            <div key={s.id} style={vertical ? { display: "flex", flexDirection: "column", gap: 6 } : { position: "relative" }}>
              {watchCard(c)}
              <span style={vertical ? { display: "inline-flex" } : { position: "absolute", top: 8, right: 8 }}>
                <ShareSessionButton target={{ kind: s.kind, id: s.id }} />
              </span>
            </div>
          ) : (
            <SessionChip
              key={s.id}
              session={s}
              today={today}
              onPress={onSessionPress}
              onReschedule={viewOnly ? undefined : onReschedule}
              onStart={viewOnly ? undefined : onStart}
              stacked={vertical}
            />
          ));
        })}

        {day.tests.map(t => <TestChip key={t.id} test={t} onPress={onTestPress} stacked={vertical} />)}
        {freeActivities.map(f => <FreeActivityChip key={f.id} activity={f} onPress={onEditActivity} stacked={vertical} />)}
        {freeWatch.map(watchCard)}
        {dayFiches.length > 0 && <DayFiches items={dayFiches} />}

        {isEmpty && !isCompDay && (
          <div style={{ height: 40, padding: "0 12px", borderRadius: 12, border: "1px dashed rgba(231,211,168,0.16)", display: "flex", alignItems: "center", fontSize: 13, color: C.tx3 }}>
            Repos
          </div>
        )}

        {!viewOnly && showAdd && (
          <div style={{ display: "flex", flexDirection: vertical ? "column" : "row", flexWrap: vertical ? undefined : "wrap", gap: vertical ? 6 : 8 }}>
            <button
              type="button"
              onClick={() => { haptic(); setShowAdd(false); onAddActivity(day.date); }}
              style={{ flex: "1 1 auto", height: 36, padding: "0 10px", whiteSpace: "nowrap", display: "flex", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: 10, border: "1px dashed " + C.brdL, background: "none", color: C.tx2, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" }}
            >
              <Plus size={12} /> Entraînement libre
            </button>
            {onAddEvent && (
              <button
                type="button"
                onClick={() => { haptic(); setShowAdd(false); onAddEvent(day.date); }}
                style={{ flex: "1 1 auto", height: 36, padding: "0 10px", whiteSpace: "nowrap", display: "flex", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: 10, border: "1px dashed " + C.brdL, background: "none", color: C.tx2, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" }}
              >
                <CalendarPlus size={12} /> Événement
              </button>
            )}
            {onAddCompetition && !isCompDay && (
              <button
                type="button"
                onClick={() => { haptic(); setShowAdd(false); onAddCompetition(day.date); }}
                style={{ flex: "1 1 auto", height: 36, padding: "0 10px", whiteSpace: "nowrap", display: "flex", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: 10, border: "1px dashed " + alpha(TYPE_COLOR.competition, 0.45), background: "none", color: TYPE_COLOR.competition, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" }}
              >
                <Trophy size={12} /> Compétition
              </button>
            )}
            {canBook && (
              <button
                type="button"
                onClick={() => { haptic(); setShowAdd(false); onBookCoach(day.date); }}
                style={{ flex: "1 1 auto", minHeight: 36, padding: vertical ? "6px 8px" : "0 10px", whiteSpace: vertical ? "normal" : "nowrap", display: "flex", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: 10, border: "1px dashed " + alpha(C.coach, 0.45), background: "none", color: C.coach, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" }}
              >
                <CalendarClock size={12} style={{ flex: "none" }} /> Rendez-vous avec le coach
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
