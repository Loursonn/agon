/**
 * Bilan des 4 semaines : périodes proposées au coach et version figée envoyée à
 * l'athlète (P45, étape 4 ; choix d'Hugo du 29/12/2026 dans `docs/DECISIONS.md`).
 */
import { BILAN_DAYS, takeaways, type Bilan, type Takeaway, type TakeawayKey } from "@shared/domain/bilan";
import { addDays, type IsoDay } from "@shared/domain/dates";

export interface Dates { from: IsoDay; to: IsoDay }

/** Période décalée de `n` blocs de 28 jours. */
export const shiftPeriod = (d: Dates, n: number): Dates => ({ from: addDays(d.from, n * BILAN_DAYS), to: addDays(d.to, n * BILAN_DAYS) });

/**
 * Le dernier bloc de 28 jours terminé, compté depuis le « Début du coaching »
 * (S1 commence donc toujours le même jour). Aucun bloc terminé : le premier, en
 * cours. Début inconnu ou à venir : les 28 jours qui finissent hier.
 */
export function defaultPeriod(coachingStart: IsoDay | null, today: IsoDay): Dates {
  if (!coachingStart || coachingStart > today) return { from: addDays(today, -BILAN_DAYS), to: addDays(today, -1) };
  let d: Dates = { from: coachingStart, to: addDays(coachingStart, BILAN_DAYS - 1) };
  for (let next = shiftPeriod(d, 1); next.to < today; next = shiftPeriod(d, 1)) d = next;
  return d;
}

export interface BilanSnapshot {
  bilan: Bilan;
  /** Phrases figées avec les chiffres : une règle changée plus tard ne les réécrit pas. */
  strengths: Takeaway[];
  levers: Takeaway[];
}

/** Ce que l'athlète n'a pas rempli reste une note du coach. */
const COACH_ONLY: ReadonlySet<TakeawayKey> = new Set<TakeawayKey>(["sans_reponse"]);

const publicSessions = <T extends { sessions: Bilan["sessions"] }>(x: T): T => ({ ...x, sessions: { ...x.sessions, reasons: [] } });

/**
 * Ce que l'athlète reçoit : tout, sauf les raisons d'annulation, les saisies
 * manquantes et la liste des séances. Retiré avant l'écriture en base, pas
 * seulement caché à l'écran.
 */
export function snapshotForAthlete(b: Bilan): BilanSnapshot {
  const { strengths, levers } = takeaways(b);
  return {
    bilan: { ...publicSessions(b), weeks: b.weeks.map(publicSessions), list: [], missing: [] },
    strengths,
    levers: levers.filter((l) => !COACH_ONLY.has(l.key)),
  };
}

/** Valeurs relevées par la montre dans ce bilan (durée et km). */
export const usesWatch = (b: Bilan): boolean => b.volume.enduranceMin.fromWatch > 0 || b.volume.runKm.fromWatch > 0;
