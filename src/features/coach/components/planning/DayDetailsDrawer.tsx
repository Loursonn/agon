import type { Appointment } from "@/api/appointments";
import { DayAppointments } from "@/features/coach/components/appointments/DayAppointments";
import { useState, useEffect } from "react";
import { CompetitionResultLine } from "@/features/shared/components/CompetitionResultLine";
import { CompetitionWatchPanel } from "@/features/shared/components/competition/CompetitionWatchPanel";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { X, Plus, ChevronLeft, Trophy } from "lucide-react";
import { C } from "@/lib/theme";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { useAuth } from "@/hooks/useAuth";
import { competitionDayLabel, type Competition } from "@/types/planning";
import type { WellnessData } from "@/features/shared/types/athlete";
import type { NutritionDailyLog } from "@/lib/nutrition";
import { CompetitionFormModal } from "./CompetitionFormModal";
import { PlanningSessionPreview } from "./PlanningSessionPreview";
import { opensInPreview } from "@/lib/sessionEditScope";
import { DayThemeEditor } from "./DayThemeEditor";
import { WatchCard } from "@/features/shared/components/planning/WatchCard";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { standsAlone, watchCardsOfDay } from "@/lib/planningCard";
import { EventCard } from "./day-details/EventCard";
import { WellnessDayView } from "./day-details/WellnessDayView";
import { NutritionDayView } from "./day-details/NutritionDayView";
import { FreeActivityDetailView } from "./day-details/FreeActivityDetailView";
import { BiometryLevelsEditor } from "./day-details/BiometryLevelsEditor";
import { isBiometric } from "./calendar/calendarUtils";
import { wellnessView } from "@/lib/wellness";
import { cn } from "@/lib/utils";

/** Titre de rubrique du pop-up du jour : lisible, la couleur de la famille reste sur le texte. */
function DaySection({ title, tone, children }: { title: string; tone: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className={cn("m-0 mb-2.5 text-[13.5px] font-semibold", tone)}>{title}</h3>
      {children}
    </section>
  );
}

// ── DayDetailsDrawer ──────────────────────────────────────────────────────────

interface DayDetailsDrawerProps {
  open: boolean;
  onClose: () => void;
  day: Date | null;
  events: CalEvent[];
  athleteId: string;
  coachId: string;
  onQuickAdd: (day: Date) => void;
  /** Rendez-vous coach / athlète de ce jour. */
  appointments?: Appointment[];
  exos?: Record<string, unknown[]>;
  sets?: Record<string, unknown[]>;
  initialSelectedEvent?: CalEvent | null;
  wellnessHistory?: Record<string, WellnessData>;
  nutritionLog?: Record<string, unknown>;
}

export function DayDetailsDrawer({
  open,
  onClose,
  day,
  events,
  athleteId,
  coachId,
  onQuickAdd,
  appointments = [],
  exos,
  sets,
  initialSelectedEvent,
  wellnessHistory,
  nutritionLog,
}: DayDetailsDrawerProps) {
  const [selectedEvent, setSelectedEvent] = useState<CalEvent | null>(initialSelectedEvent ?? null);
  const [editingComp,   setEditingComp]   = useState<Competition | null>(null);
  const [creatingComp,  setCreatingComp]  = useState(false);
  // Séance (muscu, énergie, HYROX) : aperçu centré par-dessus le panneau du jour.
  const [previewEvent, setPreviewEvent] = useState<CalEvent | null>(null);
  const { user } = useAuth();

  useEffect(() => {
    setSelectedEvent(initialSelectedEvent ?? null);
    setPreviewEvent(null);
  }, [day, initialSelectedEvent]);

  const selectEvent = (e: CalEvent) => (opensInPreview(e) ? setPreviewEvent(e) : setSelectedEvent(e));

  // Montre (P34) : une séance rattachée à une activité devient sa carte (jamais deux cartes).
  const watchDate = day ? format(day, "yyyy-MM-dd") : undefined;
  const { data: watchDays } = usePlannedVsDone(open ? athleteId : undefined, watchDate, watchDate);

  if (!open || !day) return null;

  const dateStr = format(day, "yyyy-MM-dd");
  const dayEvents    = events.filter((e) => e.date === dateStr);
  const workouts     = dayEvents.filter((e) => e.type === "workout");
  const tests        = dayEvents.filter((e) => e.type === "test");
  const competitions = dayEvents.filter((e) => e.type === "competition");
  const energyEvents = dayEvents.filter((e) => e.type === "energy");
  const freeEvents   = dayEvents.filter((e) => e.type === "free_activity");
  const lifeEvents   = dayEvents.filter((e) => e.type === "life_event");
  const watchDay     = watchDays?.[0];
  const watchCards   = watchCardsOfDay(watchDay, Date.now());
  const linkedCard   = new Map(watchCards.filter((c) => c.planned).map((c) => [`${c.planned!.kind}:${c.planned!.id}`, c]));
  const freeWatch    = watchCards.filter(standsAlone);
  const seancePath   = (id: string) => `/coach/athletes/${athleteId}/seance/${id}`;
  const eventOrWatch = (e: CalEvent) => {
    const c = linkedCard.get(`${e.type}:${e.id}`);
    return c
      ? <WatchCard key={e.id} card={c} day={watchDay} athleteId={athleteId} seancePath={seancePath} />
      : <EventCard key={e.id} event={e} athleteId={athleteId} coachId={coachId} onSelect={selectEvent} />;
  };

  const wKey = dateStr.replace(/-/g, "");
  const wellnessDay = (wellnessHistory?.[wKey] ?? wellnessHistory?.[dateStr]) ?? null;
  const painNote = wellnessDay ? wellnessView(wellnessDay).injuryNote : null;
  const nutritionDay = (nutritionLog?.[dateStr] ?? nutritionLog?.[wKey] ?? null) as NutritionDailyLog | null;

  const handleClose = () => {
    setSelectedEvent(null);
    setPreviewEvent(null);
    onClose();
  };

  return (
    <>
      {/* Fond : un clic ferme */}
      <div onClick={handleClose} className="fixed inset-0 z-40 bg-black/60" />

      {/* Pop-up du jour, centré (même pop-up en vue Semaine et Mois, chantier ergonomie 17/12) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={format(day, "EEEE d MMMM yyyy", { locale: fr })}
        className="fixed left-1/2 top-1/2 z-50 flex max-h-[86vh] w-[640px] max-w-[94vw] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[16px] border border-agon-brd bg-agon-s1 shadow-2xl"
      >
        {/* En-tête */}
        <div className="flex flex-none items-center gap-3 border-b border-agon-brd px-6 py-4">
          {selectedEvent && (
            <button
              type="button"
              onClick={() => setSelectedEvent(null)}
              aria-label="Retour au jour"
              className="flex size-8 flex-none cursor-pointer items-center justify-center rounded-[8px] border border-agon-brd-l bg-transparent text-agon-tx3"
            >
              <ChevronLeft size={16} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="agon-display text-[20px] font-medium capitalize leading-tight tracking-[0.04em] text-agon-tx">
              {selectedEvent ? selectedEvent.title : format(day, "EEEE d MMMM", { locale: fr })}
            </div>
            <div className="mt-1 text-[12.5px] text-agon-tx3">
              {selectedEvent
                ? format(day, "EEEE d MMMM yyyy", { locale: fr })
                : dayEvents.length + freeWatch.length === 0
                  ? "Aucun événement"
                  : `${dayEvents.length + freeWatch.length} événement${dayEvents.length + freeWatch.length > 1 ? "s" : ""}`}
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fermer"
            className="flex size-8 flex-none cursor-pointer items-center justify-center rounded-[8px] border border-agon-brd-l bg-transparent text-agon-tx3"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
          {selectedEvent ? (
            <FreeActivityDetailView event={selectedEvent} />
          ) : (
            <>
              {painNote && (
                <div role="alert" className="rounded-[10px] bg-agon-erreur/[0.08] px-4 py-3">
                  <div className="mb-1 text-[13px] font-semibold text-agon-erreur">Douleur signalée</div>
                  <div className="text-[13.5px] leading-normal text-agon-tx">{painNote}</div>
                </div>
              )}

              {appointments.length > 0 && (
                <div className="flex flex-col gap-2" onClick={handleClose}><DayAppointments list={appointments} /></div>
              )}

              {/* Jour de compétition — en tête du jour, cliquable pour modifier */}
              {competitions.map((e) => (
                <div key={e.id} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button
                  onClick={() => setEditingComp(e.raw as unknown as Competition)}
                  style={{
                    width: "100%", borderRadius: 6, overflow: "hidden",
                    border: "1px solid " + C.r + "60", background: C.rS,
                    cursor: "pointer", fontFamily: "inherit", textAlign: "left" as const,
                    padding: "12px 14px", display: "flex", flexDirection: "column", gap: 8,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <Trophy size={20} color={C.r} style={{ flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 9, fontWeight: 700, color: e.status === "cancelled" ? C.tx3 : C.r, textTransform: "uppercase", letterSpacing: "0.5px" }}>
                        {e.status === "cancelled" ? "Annulée" : competitionDayLabel(e.raw?.type as string | undefined)}
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: e.status === "cancelled" ? C.tx3 : C.tx, textDecoration: e.status === "cancelled" ? "line-through" : undefined }}>{e.title}</div>
                      {e.raw?.location && (
                        <div style={{ fontSize: 11, color: C.tx3, marginTop: 1 }}>{String(e.raw.location)}</div>
                      )}
                    </div>
                    {e.raw?.priority && (
                      <span style={{
                        fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 6,
                        background: C.r + "20", color: C.r, flexShrink: 0,
                      }}>
                        Importance {String(e.raw.priority)}
                      </span>
                    )}
                  </div>
                  {e.raw && <CompetitionResultLine comp={e.raw as { result_text?: string | null; result_url?: string | null; rpe_score?: number | null }} />}
                  {e.raw?.athlete_comment ? (
                    <div style={{ background: C.s1, borderRadius: 4, padding: "8px 10px" }}>
                      <div style={{ fontSize: 9, fontWeight: 700, color: C.ac, marginBottom: 3, textTransform: "uppercase", letterSpacing: "0.4px" }}>Retour de l'athlète</div>
                      <div style={{ fontSize: 12, color: C.tx2, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{String(e.raw.athlete_comment)}</div>
                    </div>
                  ) : dateStr <= format(new Date(), "yyyy-MM-dd") && (
                    <div style={{ fontSize: 11, color: C.tx3, fontStyle: "italic" }}>Pas encore de retour de l'athlète</div>
                  )}
                </button>
                {e.raw && athleteId && (
                  <CompetitionWatchPanel
                    athleteId={athleteId}
                    competition={e.raw as unknown as Competition}
                    seancePath={seancePath}
                  />
                )}
                </div>
              ))}

              {/* Événements de vie (renseignés par l'athlète) */}
              {lifeEvents.map((e) => {
                const ds = String(e.raw?.date_start ?? e.date);
                const de = String(e.raw?.date_end ?? ds);
                const fmt = (d: string) => format(new Date(d + "T12:00:00"), "d MMM", { locale: fr });
                return (
                  <div
                    key={e.id}
                    style={{
                      borderRadius: 6, border: "1px solid " + C.brdL, background: C.s2,
                      borderLeft: "3px solid " + C.tx3, padding: "10px 14px",
                    }}
                  >
                    <div style={{ fontSize: 9, fontWeight: 700, color: C.tx3, textTransform: "uppercase", letterSpacing: "0.5px" }}>
                      Événement de l'athlète
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: C.tx, marginTop: 1 }}>{e.title}</div>
                    <div style={{ fontSize: 11, color: C.tx3, marginTop: 2 }}>
                      {ds === de ? fmt(ds) : `Du ${fmt(ds)} au ${fmt(de)}`}
                    </div>
                  </div>
                );
              })}

              {dayEvents.length === 0 && freeWatch.length === 0 && (
                <div style={{ textAlign: "center", padding: "40px 0", color: C.tx3, fontSize: 13 }}>
                  Journée libre
                </div>
              )}

              {/* Thème du jour — l'intention du coach, avant le détail des séances */}
              <DayThemeEditor athleteId={athleteId} coachId={coachId} date={dateStr} />

              {workouts.length > 0 && (
                <DaySection title="Séances muscu" tone="text-agon-accent">
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {workouts.map(eventOrWatch)}
                  </div>
                </DaySection>
              )}

              {energyEvents.length > 0 && (
                <DaySection title="Séances énergétiques" tone="text-agon-info">
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {energyEvents.map(eventOrWatch)}
                  </div>
                </DaySection>
              )}

              {freeEvents.length > 0 && (
                <DaySection title="Activités libres" tone="text-agon-succes">
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {freeEvents.map((e) => (
                      <EventCard key={e.id} event={e} athleteId={athleteId} coachId={coachId} onSelect={selectEvent} />
                    ))}
                  </div>
                </DaySection>
              )}

              {freeWatch.length > 0 && (
                <DaySection title="Montre · séances libres" tone="text-agon-succes">
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {freeWatch.map((c) => (
                      <WatchCard key={c.key} card={c} day={watchDay} athleteId={athleteId} seancePath={seancePath} />
                    ))}
                  </div>
                </DaySection>
              )}

              {tests.length > 0 && (
                <DaySection title="Tests" tone="text-agon-amethyste">
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {tests.map((e) => isBiometric(e)
                      ? (
                        <div key={e.id} style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                          {eventOrWatch(e)}
                          <BiometryLevelsEditor event={e} athleteId={athleteId} />
                        </div>
                      )
                      : eventOrWatch(e))}
                  </div>
                </DaySection>
              )}

              {wellnessDay && (
                <DaySection title="Bien-être" tone="text-agon-succes">
                  <WellnessDayView wellness={wellnessDay} />
                </DaySection>
              )}

              {nutritionDay && (
                <DaySection title="Nutrition" tone="text-agon-erreur">
                  <NutritionDayView nutrition={nutritionDay} />
                </DaySection>
              )}
            </>
          )}
        </div>

        {/* Pied : actions du jour */}
        {!selectedEvent && (
          <div className="flex flex-none flex-wrap gap-2 border-t border-agon-brd px-6 py-4">
            <button
              type="button"
              onClick={() => { handleClose(); onQuickAdd(day); }}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border-none bg-agon-accent px-4 py-2.5 text-[13.5px] font-semibold text-agon-ink"
            >
              <Plus size={15} />
              Ajouter séance / test / rendez-vous
            </button>
            {competitions.length === 0 && (
              <button
                type="button"
                onClick={() => setCreatingComp(true)}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-agon-brd-l bg-transparent px-4 py-2.5 text-[13.5px] font-medium text-agon-tx2"
              >
                <Trophy size={14} />
                Ajouter une compétition
              </button>
            )}
          </div>
        )}
      </div>

      {/* Ajout d'une compétition sur ce jour */}
      {creatingComp && (
        <CompetitionFormModal
          athleteId={athleteId}
          coachId={user?.id ?? coachId}
          initialDate={dateStr}
          onClose={() => setCreatingComp(false)}
        />
      )}

      {/* Competition edit modal */}
      {editingComp && (
        <CompetitionFormModal
          athleteId={editingComp.athlete_id ?? athleteId}
          coachId={editingComp.coach_id ?? user?.id ?? ""}
          existing={editingComp}
          onClose={() => setEditingComp(null)}
        />
      )}

      {/* Séance : aperçu centré, puis « Modifier la séance » */}
      {previewEvent && (
        <PlanningSessionPreview
          event={previewEvent}
          athleteId={athleteId}
          coachId={user?.id ?? coachId}
          onClose={() => setPreviewEvent(null)}
        />
      )}
    </>
  );
}
