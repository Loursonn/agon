import { criterionField } from "@shared/domain/sessionEntry"
import type { Bloc, Exercice, ExerciceParams, ProgSession } from "./types"
import { flattenFichesToWeek } from "@/features/shared/types/fiches"

/** 'all' keeps every week's params; a number keeps only that week (flattened). */
export type BankWeekMode = 'all' | number

function isWeekRecord(p: Exercice['params']): p is Record<string, ExerciceParams> {
  return !!p && typeof p === 'object' && !('nb_series' in p)
}

/** True when at least one exercise has per-week params. */
export function hasMultiWeekParams(blocs: Bloc[]): boolean {
  return blocs.some(b => b.exercices.some(ex => isWeekRecord(ex.params)))
}

/** Highest week number found in per-week params (0 if none). */
function maxWeek(blocs: Bloc[]): number {
  let max = 0
  for (const b of blocs) for (const ex of b.exercices) {
    if (!isWeekRecord(ex.params)) continue
    for (const k of Object.keys(ex.params)) max = Math.max(max, Number(k) || 0)
  }
  return max
}

function prepareExercice(ex: Exercice, mode: BankWeekMode): Exercice {
  const base = { ...ex, id: crypto.randomUUID() }
  if (!isWeekRecord(ex.params)) return base
  if (mode === 'all') {
    // Per-exercise multi flag so the params stay editable outside a multi-week session
    return { ...base, multi_semaine: true }
  }
  const rec = ex.params
  const params = rec[String(mode)] ?? rec['1'] ?? Object.values(rec)[0]
  return { ...base, params, multi_semaine: false }
}

/** Semaines proposées pour « Varier selon la semaine » d'une fiche (vide si une seule). */
export function ficheWeeksFor(session: Pick<ProgSession, 'multi_semaine' | 'nb_semaines' | 'blocs'>): number[] {
  const n = session.multi_semaine
    ? Math.max(session.nb_semaines ?? 1, maxWeek(session.blocs))
    : maxWeek(session.blocs)
  return n > 1 ? Array.from({ length: n }, (_, i) => i + 1) : []
}

/** Deep copy with fresh ids, ready to be stored in (or inserted from) a bank. */
export function prepareBloc(bloc: Bloc, mode: BankWeekMode = 'all'): Bloc {
  const clone = structuredClone(bloc) as Bloc
  return {
    ...clone,
    id: crypto.randomUUID(),
    // Rattachements de fiches conservés ; en mode mono-semaine, variante de cette semaine
    ...(mode !== 'all' && clone.fiches ? { fiches: flattenFichesToWeek(clone.fiches, mode) } : {}),
    exercices: clone.exercices.map((ex, i) => ({ ...prepareExercice(ex, mode), sort_order: i })),
  }
}

/** Séance de la banque masquée par le coach. */
export function isBankSessionHidden(session: Pick<ProgSession, 'hidden_at'>): boolean {
  return !!session.hidden_at
}

/**
 * Masque (ou réaffiche) une séance de la banque. Les copies déjà ajoutées
 * à la programmation des athlètes sont indépendantes : rien d'autre ne change.
 */
export function setBankSessionHidden(sessions: ProgSession[], id: string, hidden: boolean, now = new Date()): ProgSession[] {
  return sessions.map(s => {
    if (s.id !== id) return s
    if (hidden) return { ...s, hidden_at: now.toISOString() }
    const { hidden_at: _h, ...rest } = s
    return rest
  })
}

/** Séance du programme d'un athlète archivée par le coach. */
export function isProgSessionArchived(session: Pick<ProgSession, 'archived_at'>): boolean {
  return !!session.archived_at
}

/** Séances actives du programme (liste, projection au calendrier, choix d'une séance). */
export function activeProgSessions<T extends Pick<ProgSession, 'archived_at'>>(sessions: T[]): T[] {
  return sessions.filter(s => !s.archived_at)
}

/** Archive (ou désarchive) une séance du programme ; les autres ne changent pas. */
export function setProgSessionArchived(sessions: ProgSession[], id: string, archived: boolean, now = new Date()): ProgSession[] {
  return sessions.map(s => {
    if (s.id !== id) return s
    if (archived) return { ...s, archived_at: now.toISOString() }
    const { archived_at: _a, ...rest } = s
    return rest
  })
}

/** Deep copy with fresh ids, ready to be stored in (or inserted from) a bank. */
export function prepareSession(input: ProgSession, mode: BankWeekMode = 'all'): ProgSession {
  // Masquage (banque) et archivage (programme) ne se recopient jamais
  const { hidden_at: _hidden, archived_at: _archived, ...session } = input
  const blocs = session.blocs.map((b, i) => ({ ...prepareBloc(b, mode), sort_order: i }))
  if (mode !== 'all') {
    return {
      ...session, id: crypto.randomUUID(), blocs, multi_semaine: false, nb_semaines: undefined,
      ...(session.fiches ? { fiches: flattenFichesToWeek(session.fiches, mode) } : {}),
      ...(session.success_criterion ? { success_criterion: criterionField(session.success_criterion, mode) ?? undefined } : {}),
    }
  }
  const weeks = maxWeek(blocs)
  return {
    ...session,
    id: crypto.randomUUID(),
    blocs,
    nb_semaines: session.multi_semaine ? Math.max(session.nb_semaines ?? 0, weeks) || undefined : session.nb_semaines,
  }
}
