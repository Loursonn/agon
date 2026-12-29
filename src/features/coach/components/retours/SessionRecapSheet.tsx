/**
 * SessionRecapSheet
 * Récap coach d'une séance de muscu réalisée (ouvert depuis Retours) :
 *   haut — mot de l'athlète + montre, chiffres clés, « À regarder », « Progrès »
 *   bas  — tableau S+1 : prévu → fait par exercice, résumé de la séance suivante,
 *          « ⧉ Réalisé » (meilleure charge + fourchette de reps prévue) et
 *          « Modifier » (pop-up : mêmes réglages que la création de séance).
 * Les modifs de la S+1 ne valent que pour elle : les séances d'après gardent
 * leurs valeurs (setOccurrenceOnly).
 */
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { X, Copy, Pencil, Watch } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Bloc, Exercice, ExerciceParams, ProgSession } from "@/features/coach/components/programmation/types"
import type { SessionSetLog } from "@/features/shared/types/athlete"
import { useSessionWeekLogs } from "@/features/coach/components/programmation/hooks/useSessionWeekLogs"
import { ExerciceParamsPanel } from "@/features/coach/components/programmation/ExerciceParamsPanel"
import { resolveExerciceParams, toMultiWeekSession } from "@/lib/sessionOccurrence"
import { formatSetsReps } from "@/lib/formatSetsReps"
import { compareDone } from "@/lib/compareDone"
import { weekLogPlan } from "@/lib/prescribed"
import { exerciseMark } from "@/lib/blocGroups"
import { PlanChangedTag } from "./SessionEntryFacts"
import { BlocFrame } from "./BlocFrame"
import { sessionPainText } from "@/lib/sessionPain"
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone"
import type { IsoDay } from "@shared/domain/dates"
import {
  applyEditToOccurrenceOnly, copyRealiseParams, fmtNum, progressVsPrevious, recapStats, setOccurrenceOnly,
} from "@/lib/sessionRecap"

interface Props {
  session:    ProgSession
  athleteId:  string
  /** Occurrence affichée (n-ième fois que la séance est planifiée). */
  occurrence: number
  onChange:   (updated: ProgSession) => void
  onClose:    () => void
  /** Ouvre l'ancienne vue détaillée (navigation par séance, éditeur complet). */
  onDetailed: () => void
}

type Tag = "realise" | "modifie"

function fmtCharge(p: ExerciceParams): string {
  if (p.charge_unit === "PDC") return "PDC"
  const unit = p.charge_unit === "%RM" ? "%" : " kg"
  if (p.charge.mode === "par_serie") return p.charge.values.map(v => (v ?? "—")).join("/") + unit
  return p.charge.value != null ? `${fmtNum(p.charge.value)}${unit}` : "—"
}
function fmtRir(p: ExerciceParams): string {
  if (p.rir.mode === "par_serie") return "RIR " + p.rir.values.map(v => v ?? "?").join("/")
  return p.rir.value == null ? "RIR libre" : `RIR ${p.rir.value}`
}
function summary(ex: Exercice, p: ExerciceParams | null): string {
  if (ex.mode === "libre" || !p) return ex.libre_text || "Libre"
  return `${formatSetsReps(p)} · ${fmtCharge(p)} · ${fmtRir(p)}`
}
function pvAt<T>(pv: { mode: "global"; value: T } | { mode: "par_serie"; values: T[] } | undefined, i: number): T | null {
  if (!pv) return null
  return pv.mode === "global" ? pv.value : (pv.values[i] ?? null)
}
const LAB = "font-data text-[10.5px] uppercase tracking-[0.14em] text-agon-tx3"
const BTN = "flex cursor-pointer items-center gap-1 rounded-[8px] border border-agon-brd-l bg-transparent px-2.5 py-1.5 text-[11.5px] font-semibold text-agon-tx"

export function SessionRecapSheet({ session, athleteId, occurrence, onChange, onClose, onDetailed }: Props) {
  const { getLogForWeek, isLoading } = useSessionWeekLogs(athleteId, session.id)
  const [tags, setTags] = useState<Record<string, Tag>>({})
  const [editing, setEditing] = useState<{ ex: Exercice; bloc: Bloc } | null>(null)

  const nextWeek = occurrence + 1
  const log = getLogForWeek(occurrence)
  const prevLog = getLogForWeek(occurrence - 1)
  const nextLog = getLogForWeek(nextWeek)
  const mods = log?.athleteModifications ?? null
  const sets = mods?.sessionSets
  // Prévu de ce jour-là (figé à la séance), sinon l'adaptation du jour ou le modèle.
  const plan = useMemo(() => weekLogPlan(log, session, occurrence), [log, session, occurrence])
  const prevuBlocs = plan.blocs
  const editable = useMemo(() => toMultiWeekSession(session), [session])

  const stats = useMemo(() => recapStats(prevuBlocs, sets, plan.occurrence), [prevuBlocs, sets, plan.occurrence])
  const prevStats = useMemo(
    () => (prevLog ? recapStats(prevuBlocs, prevLog.athleteModifications?.sessionSets, plan.occurrence) : null),
    [prevLog, prevuBlocs, plan.occurrence],
  )
  const progress = useMemo(
    () => progressVsPrevious(prevuBlocs, sets, prevLog?.athleteModifications?.sessionSets),
    [prevuBlocs, sets, prevLog],
  )

  // Montre : activité rattachée à cette séance
  const day = log?.scheduledDate as IsoDay | undefined
  const { data: pvd } = usePlannedVsDone(athleteId, day, day)
  const activity = pvd?.flatMap(d => d.planned).find(p => p.kind === "workout" && p.id === log?.id)?.activity ?? null

  const painText = sessionPainText(log?.painLevels)
  const painMax = Math.max(0, ...Object.values(log?.painLevels ?? {}))
  const toWatch = !!painText || stats.setsSkipped > 0

  const dateLabel = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", o)

  function replaceExercise(updated: Exercice, tag: Tag) {
    onChange({
      ...editable,
      blocs: editable.blocs.map(b => ({ ...b, exercices: b.exercices.map(ex => (ex.id === updated.id ? updated : ex)) })),
    })
    setTags(t => ({ ...t, [updated.id]: tag }))
  }

  /** Source du « réalisé » : ce que l'athlète avait (modif ponctuelle éventuelle), sinon le modèle. */
  function plannedFor(ex: Exercice): ExerciceParams | null {
    const src = prevuBlocs.flatMap(b => b.exercices).find(x => x.id === ex.id) ?? ex
    return resolveExerciceParams(src.params, plan.occurrence) ?? resolveExerciceParams(ex.params, occurrence)
  }

  function copyOne(ex: Exercice): boolean {
    const planned = plannedFor(ex)
    if (!planned || ex.mode === "libre") return false
    replaceExercise(setOccurrenceOnly(ex, nextWeek, copyRealiseParams(planned, sets?.[ex.id])), "realise")
    return true
  }

  function copyAll() {
    let touched = 0
    const t: Record<string, Tag> = {}
    const blocs = editable.blocs.map(b => ({
      ...b,
      exercices: b.exercices.map(ex => {
        const planned = plannedFor(ex)
        if (!planned || ex.mode === "libre") return ex
        touched++
        t[ex.id] = "realise"
        return setOccurrenceOnly(ex, nextWeek, copyRealiseParams(planned, sets?.[ex.id]))
      }),
    }))
    if (!touched) { toast.error("Rien à copier"); return }
    onChange({ ...editable, blocs })
    setTags(prev => ({ ...prev, ...t }))
    toast.success(`Séance ${nextWeek} : réalisé copié (meilleure charge + tes fourchettes de reps)`)
  }

  function validate() {
    toast.success(`Séance ${nextWeek} enregistrée`)
    onClose()
  }

  const kpis: { label: string; value: string; sub?: string; tone?: string }[] = [
    { label: "Séries", value: `${stats.setsDone}/${stats.setsPlanned}`, sub: stats.setsSkipped ? `${stats.setsSkipped} sautée${stats.setsSkipped > 1 ? "s" : ""}` : "toutes faites", tone: stats.setsSkipped ? "text-agon-alerte" : undefined },
    { label: "RPE", value: log?.rpeScore != null ? String(log.rpeScore) : "—", sub: mods?.sessionForme != null ? `forme ${mods.sessionForme}/5` : undefined },
    {
      label: "Tonnage", value: stats.tonnage ? `${stats.tonnage.toLocaleString("fr-FR")} kg` : "—",
      sub: prevStats?.tonnage && stats.tonnage ? `${stats.tonnage >= prevStats.tonnage ? "+" : ""}${Math.round(((stats.tonnage - prevStats.tonnage) / prevStats.tonnage) * 100)} % vs séance ${occurrence - 1}` : undefined,
    },
    activity?.durationS
      ? { label: "Durée", value: `${Math.round(activity.durationS / 60)} min`, sub: log?.durationS != null ? `montre · ${Math.round(log.durationS / 60)} min saisies` : "montre" }
      : { label: "Durée", value: log?.durationS != null ? `${Math.round(log.durationS / 60)} min` : "—", sub: log?.durationS != null ? "saisie par l'athlète" : "pas renseignée" },
  ]

  return (
    <div className="fixed inset-0 z-[400] flex items-end md:items-stretch md:justify-center">
      <div onClick={onClose} className="absolute inset-0 bg-black/50" />
      <div className="relative flex h-[94vh] w-full flex-col overflow-hidden rounded-t-[10px] bg-agon-bg md:my-[3vh] md:h-[94vh] md:max-w-[1180px] md:rounded-[10px]">

        {/* ── En-tête ── */}
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-agon-brd px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className={LAB}>
              Séance {occurrence}{log ? ` · ${dateLabel(log.scheduledDate, { weekday: "short", day: "numeric", month: "short" })}` : ""}
            </div>
            <div className="mt-0.5 text-[17px] font-bold text-agon-tx">{session.name}</div>
          </div>
          <button onClick={onDetailed} className={BTN} title="Navigation par séance et éditeur complet">Vue détaillée</button>
          <button onClick={onClose} aria-label="Fermer" className="flex size-8 cursor-pointer items-center justify-center rounded-[6px] border border-agon-brd-l bg-transparent text-agon-tx3"><X size={14} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3">
          {isLoading ? (
            <div className="py-10 text-center text-[12px] text-agon-tx3">Chargement…</div>
          ) : (
            <>
              {/* Mot de l'athlète + montre, en petit */}
              {(mods?.sessionComment || activity) && (
                <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                  {mods?.sessionComment && (
                    <span className="min-w-0 flex-1 text-agon-tx2"><span className={cn(LAB, "mr-2")}>Mot</span>« {mods.sessionComment} »</span>
                  )}
                  {activity && (
                    <span className="flex items-center gap-1.5 font-data text-[11px] text-agon-tx3">
                      <Watch size={12} />
                      {[activity.deviceName || activity.source, activity.durationS ? `${Math.round(activity.durationS / 60)} min` : null, activity.avgHr ? `FC moy. ${activity.avgHr}` : null].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </div>
              )}

              {/* Chiffres clés */}
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {kpis.map(k => (
                  <div key={k.label} className="rounded-[10px] border border-agon-brd bg-agon-s1 px-3 py-2.5">
                    <div className={LAB}>{k.label}</div>
                    <div className="mt-1 font-data text-[22px] font-semibold text-agon-tx">{k.value}</div>
                    {k.sub && <div className={cn("text-[11px] text-agon-tx3", k.tone)}>{k.sub}</div>}
                  </div>
                ))}
              </div>

              {/* Critère du coach et réponse, prévu du jour */}
              {log?.status === "completed" && (plan.criterion || plan.changed) && (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] border border-agon-brd bg-agon-s1 px-3 py-2.5 text-[13px]">
                  {plan.criterion && (
                    <>
                      <span className={LAB}>Séance validée si</span>
                      <span className={cn("font-data font-semibold", log.criterionMet == null ? "text-agon-tx3" : log.criterionMet ? "text-agon-succes" : "text-agon-alerte")}>
                        {log.criterionMet == null ? "— pas de réponse" : log.criterionMet ? "Oui" : "Non"}
                      </span>
                      <span className="min-w-0 text-agon-tx2 [overflow-wrap:anywhere]">{plan.criterion}</span>
                    </>
                  )}
                  {plan.changed && <span className="flex items-center gap-2 text-[12px] text-agon-tx3">Prévu ce jour-là <PlanChangedTag /></span>}
                </div>
              )}

              {/* À regarder + Progrès */}
              {(toWatch || progress.length > 0) && (
                <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                  {toWatch && (
                    <div className={cn("rounded-[10px] border px-3 py-2.5", painMax >= 4 ? "border-agon-erreur/45 bg-agon-erreur/10" : "border-agon-alerte/45 bg-agon-alerte/10")}>
                      <div className={cn(LAB, painMax >= 4 ? "text-agon-erreur" : "text-agon-alerte")}>À regarder</div>
                      {painText && (
                        <div className="mt-1.5 text-[13px] text-agon-tx">
                          <span className="font-semibold">Douleur : </span>{painText}
                          {log?.painNote && <div className="mt-0.5 text-[12px] italic text-agon-tx2">« {log.painNote} »</div>}
                        </div>
                      )}
                      {stats.skippedExos.map(s => (
                        <div key={s.id} className="mt-1 text-[12.5px] text-agon-tx">
                          <span className="font-data text-agon-alerte">{s.count}</span> série{s.count > 1 ? "s" : ""} sautée{s.count > 1 ? "s" : ""} · <span className="text-agon-tx2">{s.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {progress.length > 0 && (
                    <div className="rounded-[10px] border border-agon-succes/45 bg-agon-succes/10 px-3 py-2.5">
                      <div className={cn(LAB, "text-agon-succes")}>Progrès vs séance {occurrence - 1}</div>
                      {progress.map(p => (
                        <div key={p.id} className="mt-1 flex items-center gap-2 text-[13px]">
                          <span className="min-w-[64px] font-data text-agon-succes">{p.label}</span>
                          <span className="text-agon-tx">{p.name} · {p.best.kg != null ? `${fmtNum(p.best.kg)} × ${p.best.reps}` : `PDC × ${p.best.reps}`}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── Tableau S+1 ── */}
              <div className="mt-5 flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-bold text-agon-tx">Séance {nextWeek}</div>
                  <div className="text-[11.5px] text-agon-tx3">
                    {nextLog ? dateLabel(nextLog.scheduledDate, { weekday: "long", day: "numeric", month: "short" }) : "pas encore planifiée"} · tes modifs ne valent que pour cette séance
                  </div>
                </div>
                {stats.setsDone > 0 && (
                  <button onClick={copyAll} className={BTN}><Copy size={12} /> Tout copier du réalisé</button>
                )}
              </div>

              <div className="mt-2 flex flex-col gap-2.5">
                <div className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_auto] gap-3 px-3 md:grid">
                  <span className={LAB}>Exercice</span>
                  <span className={LAB}>Prévu → fait</span>
                  <span className={LAB}>Séance {nextWeek}</span>
                  <span />
                </div>
                {editable.blocs.map((b, bi) => b.exercices.length === 0 ? null : (
                <BlocFrame key={b.id} index={bi} name={b.name} color={b.color}>
                {b.exercices.map((ex, ei) => {
                  const planned = plannedFor(ex)
                  const done = (sets?.[ex.id] ?? []) as SessionSetLog[]
                  const next = resolveExerciceParams(ex.params, nextWeek)
                  const tag = tags[ex.id]
                  const comment = mods?.exerciceComments?.[ex.id]
                  const kgComparable = planned?.charge_unit === "kg"
                  return (
                    <div key={ex.id} className="grid grid-cols-1 gap-2 border-b border-agon-brd px-3 py-2.5 last:border-b-0 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_auto] md:items-center md:gap-3">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-agon-tx">
                          <span className="mr-1.5 font-data font-normal text-agon-tx3">{exerciseMark(bi, ei, b.exercices.length)}</span>{ex.exercise_name || "—"}
                        </div>
                        {comment && <div className="mt-0.5 text-[11.5px] italic text-agon-tx2">« {comment} »</div>}
                      </div>
                      <div className="min-w-0">
                        <div className="font-data text-[10.5px] text-agon-tx3">{summary(ex, planned)}</div>
                        {done.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {done.map((s, k) => {
                              if (!s.done) return <span key={k} className="rounded-[7px] border border-agon-brd px-1.5 py-0.5 font-data text-[11px] text-agon-tx3">—</span>
                              const cmp = [compareDone(s.reps, pvAt(planned?.reps, k)), kgComparable ? compareDone(s.kg, pvAt(planned?.charge, k)) : "neutre"]
                              const up = cmp.includes("plus"), down = cmp.includes("moins")
                              return (
                                <span key={k} title={s.rir != null ? `RIR ${s.rir}` : undefined}
                                  className={cn("rounded-[7px] border px-1.5 py-0.5 font-data text-[11px]",
                                    up && !down ? "border-agon-accent/55 text-agon-accent" : down && !up ? "border-agon-erreur/45 text-agon-erreur" : "border-agon-succes/45 text-agon-tx")}>
                                  {s.kg != null ? `${fmtNum(s.kg)}×${s.reps ?? "—"}` : `${s.reps ?? "—"}`}{s.rir != null && <span className="text-agon-tx3"> @{s.rir}</span>}
                                </span>
                              )
                            })}
                          </div>
                        )}
                        {done.length === 0 && planned && log?.status === "completed" && <div className="mt-0.5 text-[11px] text-agon-erreur">Non réalisé</div>}
                      </div>
                      <div className={cn("min-w-0 rounded-[8px] px-2 py-1.5", tag ? "border border-agon-accent/50 bg-agon-accent/10" : "bg-agon-s1")}>
                        <div className={cn("font-data text-[11.5px]", tag ? "text-agon-accent" : "text-agon-tx2")}>{summary(ex, next)}</div>
                        {tag && <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-agon-accent">{tag === "realise" ? "copié du réalisé" : "modifié"}</div>}
                      </div>
                      <div className="flex gap-1.5">
                        {done.some(s => s.done) && ex.mode !== "libre" && (
                          <button onClick={() => { if (copyOne(ex)) toast.success(`${ex.exercise_name} : réalisé copié sur la séance ${nextWeek}`) }} className={BTN} title="Meilleure charge réalisée + ta fourchette de reps prévue">
                            <Copy size={12} /> Réalisé
                          </button>
                        )}
                        <button onClick={() => setEditing({ ex, bloc: b })} className={BTN}><Pencil size={12} /> Modifier</button>
                      </div>
                    </div>
                  )
                })}
                </BlocFrame>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button onClick={onDetailed} className={cn(BTN, "border-dashed text-agon-tx2")} title="Ajout dans l'éditeur complet">+ Ajouter un exercice</button>
                <div className="flex-1" />
                <button onClick={validate} className="cursor-pointer rounded-[10px] border-0 bg-agon-accent px-4 py-2.5 text-[13.5px] font-bold text-agon-ink">
                  Valider la séance {nextWeek}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {editing && (
        <ExerciseS1Editor
          exercice={editing.ex}
          bloc={editing.bloc}
          week={nextWeek}
          athleteId={athleteId}
          onClose={() => setEditing(null)}
          onEdit={edited => replaceExercise(applyEditToOccurrenceOnly(editing.ex, edited, nextWeek), "modifie")}
        />
      )}
    </div>
  )
}

/** Pop-up « Modifier » : réglages de la création de séance, pour la S+1 seulement. Enregistré à chaque modif. */
function ExerciseS1Editor({ exercice, bloc, week, athleteId, onClose, onEdit }: {
  exercice: Exercice; bloc: Bloc; week: number; athleteId: string
  onClose: () => void; onEdit: (edited: Exercice) => void
}) {
  const [draft, setDraft] = useState(exercice)
  const change = (d: Exercice) => { setDraft(d); onEdit(d) }
  return (
    <div className="fixed inset-0 z-[450] flex items-end justify-center md:items-center">
      <div onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[10px] border border-agon-brd bg-agon-bg md:max-w-[620px] md:rounded-[10px]">
        <div className="flex shrink-0 items-center gap-2 border-b border-agon-brd px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className={LAB}>Séance {week} seulement</div>
            <div className="text-[15px] font-bold text-agon-tx">{exercice.exercise_name || "Exercice"}</div>
          </div>
          <button onClick={onClose} aria-label="Fermer" className="flex size-8 cursor-pointer items-center justify-center rounded-[6px] border border-agon-brd-l bg-transparent text-agon-tx3"><X size={14} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3">
          <ExerciceParamsPanel
            exercice={draft}
            blocSeriesMode={bloc.series_mode}
            blocSeriesCount={bloc.series_count}
            sessionMultiSemaine
            activeWeek={week}
            athleteId={athleteId}
            onChange={change}
          />
          <div className="mt-2 text-[11px] text-agon-tx3">Séries, reps, charge, RIR, tempo, cluster et retour vidéo : séance {week} seulement. Le mode, la méthode et la consigne restent ceux de l&apos;exercice.</div>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-3 border-t border-agon-brd px-4 py-3">
          <span className="text-[11.5px] text-agon-tx3">Enregistré automatiquement</span>
          <button onClick={onClose} className="cursor-pointer rounded-[8px] border-0 bg-agon-accent px-4 py-1.5 text-[12.5px] font-bold text-agon-ink">OK</button>
        </div>
      </div>
    </div>
  )
}
