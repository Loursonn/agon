import { addedExercisesOf } from "@/lib/addedExercises";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useEffect } from "react";
import { Pencil, X } from "lucide-react";
import { C } from "@/lib/theme";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import type { AthleteModifications } from "@/features/shared/types/athlete";
import { useProgrammation } from "@/features/coach/components/programmation/hooks/useProgrammation";
import type { ProgSession } from "@/features/coach/components/programmation/types";
import { workoutPlanSource } from "@/lib/prescribed";
import type { PrescribedWorkout } from "@shared/domain/sessionEntry";
import { SessionEntryFacts } from "@/features/coach/components/retours/SessionEntryFacts";
import { useSessionOccurrence } from "@/features/shared/hooks/useSessionOccurrence";
import { AthleteChoicesPanel, AthleteMoveBadge } from "../AthleteChoicesPanel";
import { SessionStatusBadge } from "@/features/shared/components/SessionStatusBadge";
import { eventDisplayStatus } from "./dayDetailsConstants";
import { rpeColor, rpeBg, buildExoRows } from "./dayDetailsUtils";
import { ExoAccordionRow } from "./ExoAccordionRow";
import { WatchResultBlock } from "@/features/shared/components/planning/WatchResultBlock";
import type { WatchResult } from "@/lib/watchResult";

/**
 * Aperçu centré d'une séance muscu du Planning : exercices prévus (et réalisés
 * si elle est faite). `onEdit` : bouton « Modifier la séance » (séance à venir).
 */
export function WorkoutRecapModal({ event, athleteId, onClose, onEdit, onChain, chainLabel, watch }: {
  event: CalEvent;
  athleteId: string;
  onClose: () => void;
  onEdit?: () => void;
  /** Séances enchaînées : « Enchaîner… » ou « Enchaînement ». */
  onChain?: () => void;
  chainLabel?: string;
  /** Séance faite avec une montre : résultat affiché avant le récap. */
  watch?: { result: WatchResult; open: () => void };
}) {
  const mods = (event.raw?.athlete_modifications as AthleteModifications | null) ?? null;
  const sessionSets = mods?.sessionSets ?? null;
  const isCompleted = event.status === "completed";
  const sessionId = event.raw?.session_id as string | undefined;
  // Occurrence de ce jour (n-ième fois que la séance est planifiée) ; séance
  // projetée du bloc : sa semaine du bloc.
  const isProjected = event.raw?.source === "block_plan";
  const { data: occurrence } = useSessionOccurrence(athleteId, isProjected ? undefined : sessionId, event.date);
  const weekNumber = isProjected ? Number(event.raw?.week ?? 1) : occurrence;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { data: progSessions = [], isLoading } = useProgrammation(athleteId);
  const progSession = progSessions.find((s: ProgSession) => s.id === sessionId);
  // Prévu de ce jour-là : figé si la séance est faite ou passée, sinon la modif
  // ponctuelle du coach ou le programme.
  const plan = workoutPlanSource({
    status: event.status ?? null, scheduled_date: event.date, athlete_modifications: mods,
    prescribed: event.raw?.prescribed as PrescribedWorkout | null | undefined,
  }, progSession, weekNumber ?? 1);
  const sourceSession = plan.blocs.length ? { ...(progSession ?? { id: sessionId ?? "", name: event.title, short: "", recurrence: "once" as const, multi_semaine: false }), blocs: plan.blocs } : progSession;
  const exoRows = buildExoRows(sourceSession, sessionSets, plan.blocs.length ? plan.occurrence : weekNumber, addedExercisesOf(mods));
  const durationS = event.raw?.duration_s as number | null | undefined;

  // Stats summary
  const totalPlanned = exoRows.filter(e => e.planned).length;
  // Exercices du programme réalisés (un ajout de l'athlète n'est pas « prévu »).
  const totalDone = exoRows.filter(e => (totalPlanned ? e.planned : true) && e.actual.length > 0).length;
  const totalSets = exoRows.reduce((acc, e) => acc + e.actual.length, 0);

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(0,0,0,0.65)" }} />
      <div role="dialog" aria-label={event.title} style={{
        position: "fixed", top: "50%", left: "50%", zIndex: 71,
        transform: "translate(-50%, -50%)",
        width: 720, maxWidth: "96vw", maxHeight: "90vh",
        background: C.s1, borderRadius: 6, border: "1px solid " + C.brd,
        display: "flex", flexDirection: "column", overflow: "hidden",
      }}>

        {/* Header */}
        <div style={{
          padding: "16px 20px", borderBottom: "1px solid " + C.brd,
          display: "flex", alignItems: "center", gap: 10, flexShrink: 0,
        }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: C.tx }}>{event.title}</div>
            <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11, color: C.tx3 }}>{format(new Date(event.date), "d MMMM yyyy", { locale: fr })}</span>
              {eventDisplayStatus(event) && <SessionStatusBadge status={eventDisplayStatus(event)!} size="sm" />}
              {event.rpe != null && (
                <span style={{
                  fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 6,
                  background: rpeBg(event.rpe), color: rpeColor(event.rpe),
                }}>
                  RPE {event.rpe}/10
                </span>
              )}
              {isProjected && (
                <span style={{ fontSize: 9, padding: "2px 7px", borderRadius: 6, background: C.s2, color: C.tx3, fontStyle: "italic" }}>
                  Prévue (bloc)
                </span>
              )}
              {mods?.coachOverride && !mods.coachOverride.frozen && (
                <span style={{ fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 6, background: C.oS, color: C.o }}>
                  Adaptée ce jour
                </span>
              )}
              <AthleteMoveBadge event={event} />
              {mods?.sessionForme != null && (
                <span style={{
                  fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 6,
                  background: mods.sessionForme >= 4 ? C.gS : mods.sessionForme >= 3 ? C.oS : C.rS,
                  color: mods.sessionForme >= 4 ? C.g : mods.sessionForme >= 3 ? C.o : C.r,
                }}>
                  Forme {mods.sessionForme}/5
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} style={{
            width: 32, height: 32, borderRadius: 4, border: "1px solid " + C.brdL,
            background: "transparent", color: C.tx3, cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <X size={16} />
          </button>
        </div>

        {isCompleted && !isProjected && (
          <div style={{ padding: "8px 20px 0" }}>
            <SessionEntryFacts facts={{
              durationMin: durationS != null ? Math.round(durationS / 60) : null,
              criterion: plan.criterion, criterionMet: event.raw?.criterion_met as boolean | null | undefined, planChanged: plan.changed,
            }} />
          </div>
        )}

        {watch && (
          <div style={{ padding: "12px 20px 0" }}>
            <WatchResultBlock result={watch.result} onOpen={watch.open} />
          </div>
        )}

        {/* Quick stats bar */}
        {isCompleted && !isLoading && exoRows.length > 0 && (
          <div style={{
            display: "flex", gap: 1, padding: "0 20px", marginTop: 12,
          }}>
            {[
              { label: "Exercices", value: `${totalDone}/${totalPlanned || exoRows.length}`, color: totalDone >= totalPlanned ? C.g : C.o },
              { label: "Séries", value: String(totalSets), color: C.ac },
              ...(event.rpe != null ? [{ label: "RPE", value: `${event.rpe}/10`, color: rpeColor(event.rpe) }] : []),
            ].map(({ label, value, color }) => (
              <div key={label} style={{
                flex: 1, textAlign: "center", padding: "8px 6px",
                background: C.s2, borderRadius: 4,
              }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: C.tx3, textTransform: "uppercase", letterSpacing: "0.3px" }}>{label}</div>
                <div style={{ fontSize: 16, fontWeight: 800, color, marginTop: 2 }}>{value}</div>
              </div>
            ))}
          </div>
        )}

        {/* Body — accordion list */}
        <div style={{ flex: 1, overflowY: "auto", padding: "12px 20px 20px", display: "flex", flexDirection: "column", gap: 6 }}>
          {isLoading ? (
            <div style={{ textAlign: "center", padding: "30px 0", color: C.tx3, fontSize: 12 }}>Chargement…</div>
          ) : exoRows.length === 0 ? (
            <div style={{ textAlign: "center", padding: "30px 0", color: C.tx3, fontSize: 12, background: C.s2, borderRadius: 4 }}>
              Aucun exercice trouvé pour cette séance
            </div>
          ) : (
            <>
              {exoRows.map((exo, idx) => {
                const showBlocHeader = idx === 0 || exo.blocName !== exoRows[idx - 1].blocName;
                return (
                  <div key={exo.id}>
                    {showBlocHeader && (
                      <div style={{
                        fontSize: 10, fontWeight: 700, color: C.ac,
                        textTransform: "uppercase", letterSpacing: "0.5px",
                        marginBottom: 4, marginTop: idx > 0 ? 10 : 2,
                        paddingLeft: 2,
                      }}>
                        {exo.blocName}
                      </div>
                    )}
                    <ExoAccordionRow
                      exo={exo}
                      isCompleted={isCompleted}
                      exerciceComment={mods?.exerciceComments?.[exo.id]}
                    />
                  </div>
                );
              })}

              <div style={{ marginTop: 6 }}>
                <AthleteChoicesPanel
                  event={event}
                  plannedExerciceIds={(sourceSession?.blocs ?? []).flatMap((b) => b.exercices.map((ex) => ex.id))}
                />
              </div>

            </>
          )}
        </div>

        {(onEdit || onChain) && (
          <div style={{ padding: "12px 20px", borderTop: "1px solid " + C.brd, display: "flex", justifyContent: "flex-end", gap: 8, flexShrink: 0 }}>
            {onChain && (
              <button
                onClick={onChain}
                style={{
                  padding: "10px 18px", borderRadius: 4, border: "1px solid " + C.brdL, background: "transparent",
                  color: C.tx, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                }}
              >
                {chainLabel ?? "Enchaîner…"}
              </button>
            )}
            {onEdit && (
            <button
              onClick={onEdit}
              style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "10px 18px", borderRadius: 4, border: "1px solid " + C.ac, background: C.ac,
                color: C.ink, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
              }}
            >
              <Pencil size={13} /> Modifier la séance
            </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
