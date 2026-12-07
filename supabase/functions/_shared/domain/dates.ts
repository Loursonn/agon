/**
 * Jours calendaires — UN seul format exposé par la couche données :
 * "YYYY-MM-DD" (jour local de l'athlète).
 *
 * Pur, sans dépendance : importé par le front (`@shared/domain/dates`) et par
 * les Edge Functions. L'ancien stockage (`app_data`) écrit des clés compactes
 * "YYYYMMDD" : c'est ce décalage qui empêchait l'accueil coach, les alertes
 * wellness et l'assistant IA de voir quoi que ce soit (2026-11-07).
 */

export type IsoDay = string;

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const COMPACT = /^(\d{4})(\d{2})(\d{2})$/;

function valid(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** "YYYY-MM-DD" ou "YYYYMMDD" → "YYYY-MM-DD" ; tout le reste (clés de semaine "1".."4", texte) → null. */
export function toIsoDay(key: unknown): IsoDay | null {
  if (typeof key !== "string") return null;
  const k = key.trim();
  const m = ISO.exec(k) ?? COMPACT.exec(k);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return valid(y, mo, d) ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export function isIsoDay(v: unknown): v is IsoDay {
  return typeof v === "string" && ISO.test(v) && toIsoDay(v) === v;
}

/** "YYYY-MM-DD" → "YYYYMMDD" (écriture dans l'ancien stockage tant qu'il existe). */
export function toCompactDay(day: IsoDay): string {
  return day.replace(/-/g, "");
}

/** Jour local de l'appareil (jamais `toISOString`, qui donne la veille après minuit à Paris). */
export function localIsoDay(d: Date = new Date()): IsoDay {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Décale un jour ISO de n jours (calcul en UTC, indépendant de l'heure d'été). */
export function addDays(day: IsoDay, n: number): IsoDay {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/** Réindexe un dictionnaire daté en clés ISO ; les clés non datées sont écartées. */
export function byIsoDay<T>(map: Record<string, T> | null | undefined): Record<IsoDay, T> {
  const out: Record<IsoDay, T> = {};
  for (const [k, v] of Object.entries(map ?? {})) {
    const day = toIsoDay(k);
    if (day && !(day in out && isIsoDay(k) === false)) out[day] = v;
  }
  return out;
}

// ── Affichage ────────────────────────────────────────────────────────────────
// Un seul format de date dans l'app (audit T7, 29/11/2026) : « 20 sept. »,
// « 20 sept. 2026 », « dim. 20 sept. ». En minuscules, abréviations de
// l'Intl fr-FR, sans `Date` locale (aucune dérive de fuseau).

const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const WEEKDAYS_SHORT = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];

export type DayFormat = { year?: boolean; weekday?: boolean };

/**
 * Jour ou horodatage → jour local "YYYY-MM-DD". Un horodatage complet
 * ("2026-11-23T23:30:00Z") est ramené au jour de l'appareil, comme l'heure
 * affichée à côté.
 */
function displayDay(value: string | Date | null | undefined): IsoDay | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : localIsoDay(value);
  const day = toIsoDay(value);
  if (day) return day;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : localIsoDay(d);
}

/** « 20 sept. », « 20 sept. 2026 » (year), « dim. 20 sept. » (weekday). Absent ou illisible → « — ». */
export function fmtDay(value: string | Date | null | undefined, opts: DayFormat = {}): string {
  const day = displayDay(value);
  if (!day) return "—";
  const [y, m, d] = day.split("-").map(Number);
  let s = `${d} ${MONTHS_SHORT[m - 1]}`;
  if (opts.year) s += ` ${y}`;
  if (opts.weekday) s = `${WEEKDAYS_SHORT[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${s}`;
  return s;
}

/** « 23 → 29 nov. », « 30 nov. → 6 déc. », avec l'année à la fin si demandée (ou à chaque bout si elle change). */
export function fmtDayRange(start: string | Date | null | undefined, end: string | Date | null | undefined, opts: { year?: boolean } = {}): string {
  const a = displayDay(start);
  const b = displayDay(end);
  if (!a || !b) return a ? fmtDay(a, opts) : b ? fmtDay(b, opts) : "—";
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  if (!sameYear) return `${fmtDay(a, { year: true })} → ${fmtDay(b, { year: true })}`;
  const head = a.slice(0, 7) === b.slice(0, 7) ? String(Number(a.slice(8))) : fmtDay(a);
  return `${head} → ${fmtDay(b, opts)}`;
}
