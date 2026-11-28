/**
 * Suivi de la femme (décisions d'Hugo du 2026-11-28, docs/SUIVI_FEMME.md).
 *
 * Pur, sans réseau. Jamais appelé par une fonction d'IA : rien de ce qu'il lit
 * ne part vers un modèle.
 *
 * Principes (littérature : McNulty 2020, Elliott-Sale 2021 et 2025) :
 *  - aucune « phase » du cycle n'est calculée ni affichée, aucun programme par
 *    phase : on adapte la séance du jour à ce que l'athlète ressent ;
 *  - le feu du jour ne change pas : le cycle ajoute un « point d'attention »,
 *    comparé à l'habitude de l'athlète (z-score sur 28 jours, méthode de Marine) ;
 *  - les signaux de fond (cycle absent ou irrégulier, règles longues, baisse
 *    d'énergie qui dure, fuites) deviennent des alertes « à orienter » pour le
 *    coach. Seuils : FIGO 2018 (cycle 24-38 j, règles ≤ 8 j), Gordon 2017
 *    (aménorrhée ≥ 3 mois). Le coach observe, adapte et oriente ; il ne
 *    diagnostique pas.
 */
import { addDays, type IsoDay, isIsoDay } from "./dates.ts";

// ── Données ───────────────────────────────────────────────────────────────────

export const CYCLE_TAGS = ["cramps", "bloating", "back", "breasts", "headache", "digestion", "mood", "leak"] as const;
export type CycleTag = (typeof CYCLE_TAGS)[number];

export const CYCLE_TAG_LABEL: Record<CycleTag, string> = {
  cramps: "Crampes, ventre",
  bloating: "Ballonnements",
  back: "Bas du dos",
  breasts: "Seins sensibles",
  headache: "Maux de tête",
  digestion: "Digestion",
  mood: "Humeur",
  leak: "Fuite urinaire à l'effort",
};

/** 0 non, 1 traces, 2 léger, 3 moyen, 4 abondant. */
export type Bleeding = 0 | 1 | 2 | 3 | 4;
export const BLEEDING_LABEL: readonly string[] = ["Non", "Traces", "Léger", "Moyen", "Abondant"];

export interface CycleDay {
  day: IsoDay;
  bleeding: Bleeding | null;
  /** Symptômes du cycle, 1 très gênants → 5 aucun. */
  symptoms: number | null;
  tags: CycleTag[];
}

export type Regularity = "regular" | "irregular" | "none";
export type Leaks = "never" | "sometimes" | "often";

/** Bilan d'entrée : le minimum utile (hors HDS, décision du 2026-11-13). */
export interface FemaleIntake {
  id: string;
  createdAt: string;
  /** Contraception hormonale (pilule, implant, stérilet hormonal…), jamais le type. */
  hormonal: boolean;
  regularity: Regularity;
  lastPeriodStart: IsoDay | null;
  usualCycleDays: number | null;
  painfulPeriods: boolean;
  heavyBleeding: boolean;
  intermenstrual: boolean;
  urinaryLeaks: Leaks;
  pelvicHeaviness: boolean;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};

export function readCycleTags(v: unknown): CycleTag[] {
  if (!Array.isArray(v)) return [];
  const set = new Set<CycleTag>();
  for (const t of v) if ((CYCLE_TAGS as readonly string[]).includes(t as string)) set.add(t as CycleTag);
  return CYCLE_TAGS.filter((t) => set.has(t));
}

/** Ligne de `cycle_days` (ou saisie de l'écran) → `CycleDay`, null si illisible ou vide. */
export function readCycleDay(raw: unknown): CycleDay | null {
  if (!isObj(raw) || !isIsoDay(raw.day)) return null;
  const day: CycleDay = {
    day: raw.day,
    bleeding: int(raw.bleeding, 0, 4) as Bleeding | null,
    symptoms: int(raw.symptoms, 1, 5),
    tags: readCycleTags(raw.tags),
  };
  return isEmptyCycleDay(day) ? null : day;
}

export function isEmptyCycleDay(d: Pick<CycleDay, "bleeding" | "symptoms" | "tags">): boolean {
  return d.bleeding == null && d.symptoms == null && d.tags.length === 0;
}

/** Ligne de `female_intakes` → `FemaleIntake`, null si illisible. */
export function readIntakeRow(raw: unknown): FemaleIntake | null {
  if (!isObj(raw) || typeof raw.id !== "string" || typeof raw.hormonal !== "boolean") return null;
  const regularity = raw.regularity;
  if (regularity !== "regular" && regularity !== "irregular" && regularity !== "none") return null;
  const leaks = raw.urinary_leaks === "sometimes" || raw.urinary_leaks === "often" ? raw.urinary_leaks : "never";
  return {
    id: raw.id,
    createdAt: typeof raw.created_at === "string" ? raw.created_at : "",
    hormonal: raw.hormonal,
    regularity,
    lastPeriodStart: isIsoDay(raw.last_period_start) ? raw.last_period_start : null,
    usualCycleDays: int(raw.usual_cycle_days, 15, 90),
    painfulPeriods: raw.painful_periods === true,
    heavyBleeding: raw.heavy_bleeding === true,
    intermenstrual: raw.intermenstrual === true,
    urinaryLeaks: leaks,
    pelvicHeaviness: raw.pelvic_heaviness === true,
  };
}

// ── Règles et cycles ──────────────────────────────────────────────────────────

export const CYCLE_PARAMS = {
  version: "cycle-2026-11-28",
  /** Un jour de règles : au moins « léger ». Des traces seules n'ouvrent pas des règles. */
  periodMin: 2 as Bleeding,
  /** Deux jours de règles séparés par ce nombre de jours au plus = les mêmes règles. */
  periodGapDays: 1,
  /** Cycle normal (FIGO 2018). */
  cycleMin: 24,
  cycleMax: 38,
  /** Règles longues (FIGO 2018). */
  periodMaxDays: 8,
  /** Pas de règles depuis ce nombre de jours (aménorrhée ≥ 3 mois, Gordon 2017). */
  noPeriodDays: 90,
  /** Habitude des symptômes : 28 jours avant la saisie, 7 saisies au moins. */
  habitDays: 28,
  habitMinEntries: 7,
  sdFloor: 0.5,
  symptomsZ: -1.5,
  /** Sans habitude : point d'attention à partir de cette note (1-5). */
  symptomsLow: 2,
  /** Règles abondantes « inhabituelles » : moins de ce taux de jours abondants sur 90 jours. */
  heavyHabitDays: 90,
  heavyHabitMinDays: 5,
  heavyUsualShare: 0.25,
  /** Baisse durable d'énergie et d'envie : 21 jours comparés aux 63 d'avant. */
  dropWindowDays: 21,
  dropHabitDays: 63,
  dropMinEntries: 14,
  dropZ: -1,
  /** Une alerte sans épisode précis (énergie) se tait ce nombre de jours après « C'est fait ». */
  muteDays: 28,
  /** Fuite urinaire notée dans le wellness sur cette période. */
  leakDays: 30,
} as const;

export interface PeriodEpisode {
  start: IsoDay;
  end: IsoDay;
  /** Durée en jours, du premier au dernier jour de règles. */
  days: number;
  heavyDays: number;
}

function daysBetween(a: IsoDay, b: IsoDay): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

const sortDays = (days: readonly CycleDay[]) => [...days].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));

/** Règles notées, dans l'ordre. Un jour sans saisie ou à « traces » au milieu ne les coupe pas. */
export function periodEpisodes(days: readonly CycleDay[]): PeriodEpisode[] {
  const P = CYCLE_PARAMS;
  const out: PeriodEpisode[] = [];
  let cur: PeriodEpisode | null = null;
  for (const d of sortDays(days)) {
    if (d.bleeding == null || d.bleeding < P.periodMin) continue;
    if (cur && daysBetween(cur.end, d.day) <= P.periodGapDays + 1) {
      cur.end = d.day;
      cur.days = daysBetween(cur.start, d.day) + 1;
      if (d.bleeding === 4) cur.heavyDays++;
    } else {
      cur = { start: d.day, end: d.day, days: 1, heavyDays: d.bleeding === 4 ? 1 : 0 };
      out.push(cur);
    }
  }
  return out;
}

/** Longueur de chaque cycle complet noté (du début de règles au début suivant). */
export function cycleLengths(episodes: readonly PeriodEpisode[]): { start: IsoDay; days: number }[] {
  const out: { start: IsoDay; days: number }[] = [];
  for (let i = 1; i < episodes.length; i++) out.push({ start: episodes[i - 1].start, days: daysBetween(episodes[i - 1].start, episodes[i].start) });
  return out;
}

/** Début des dernières règles connues : saisies, sinon le bilan. */
export function lastPeriodStart(episodes: readonly PeriodEpisode[], intake: FemaleIntake | null): IsoDay | null {
  const fromDays = episodes.length ? episodes[episodes.length - 1].start : null;
  const fromIntake = intake?.lastPeriodStart ?? null;
  if (fromDays && fromIntake) return fromDays > fromIntake ? fromDays : fromIntake;
  return fromDays ?? fromIntake;
}

/** Jour du cycle (J1 = premier jour des règles), null si inconnu. Un repère, pas une phase. */
export function cycleDayNumber(today: IsoDay, start: IsoDay | null): number | null {
  if (!start || start > today) return null;
  return daysBetween(start, today) + 1;
}

// ── Point d'attention du jour ─────────────────────────────────────────────────

export interface CycleAttention {
  key: "symptoms" | "heavy";
  text: string;
}

const fr = (x: number, d = 1) => x.toFixed(d).replace(".", ",");

function meanSd(xs: readonly number[]): { mean: number; sd: number } {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const v = xs.length > 1 ? xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1) : 0;
  return { mean, sd: Math.sqrt(v) };
}

export const ATTENTION_ADVICE = "séance B (moins de volume) ou C (moins d'intensité) possible";

/**
 * Point d'attention du jour, à afficher sous le feu (qui garde sa couleur).
 * Saisie de référence : aujourd'hui, sinon hier. Vide si rien à signaler.
 */
export function cycleAttention(days: readonly CycleDay[], today: IsoDay): CycleAttention[] {
  const P = CYCLE_PARAMS;
  const byDay = new Map(days.map((d) => [d.day, d]));
  const ref = byDay.get(today) ?? byDay.get(addDays(today, -1));
  if (!ref) return [];
  const out: CycleAttention[] = [];

  if (ref.symptoms != null) {
    const from = addDays(ref.day, -P.habitDays);
    const xs = days.filter((d) => d.day >= from && d.day < ref.day && d.symptoms != null).map((d) => d.symptoms!);
    if (xs.length >= P.habitMinEntries) {
      const h = meanSd(xs);
      const z = (ref.symptoms - h.mean) / Math.max(h.sd, P.sdFloor);
      if (z <= P.symptomsZ) {
        out.push({ key: "symptoms", text: `Symptômes du cycle plus marqués que d'habitude (${ref.symptoms}/5, habitude ${fr(h.mean)})` });
      }
    } else if (ref.symptoms <= P.symptomsLow) {
      out.push({ key: "symptoms", text: `Symptômes du cycle gênants (${ref.symptoms}/5)` });
    }
  }

  if (ref.bleeding === 4) {
    const from = addDays(ref.day, -P.heavyHabitDays);
    const bleedDays = days.filter((d) => d.day >= from && d.day < ref.day && d.bleeding != null && d.bleeding >= P.periodMin);
    if (bleedDays.length < P.heavyHabitMinDays) out.push({ key: "heavy", text: "Règles abondantes" });
    else if (bleedDays.filter((d) => d.bleeding === 4).length / bleedDays.length < P.heavyUsualShare) {
      out.push({ key: "heavy", text: "Règles plus abondantes que d'habitude" });
    }
  }
  return out;
}

// ── Alertes « à orienter » (coach) ────────────────────────────────────────────

export type FemaleAlertKey = "no_period" | "cycle_length" | "long_period" | "energy_drop" | "leak" | "intake_signs";
/** Vers qui orienter : médecin (ou gynécologue, sage-femme), vigilance du coach, kiné du périnée. */
export type FemaleAlertLevel = "medecin" | "vigilance" | "kine";

export interface FemaleAlert {
  key: FemaleAlertKey;
  /** Repère de l'épisode : « C'est fait » vaut pour lui seul. */
  ref: string;
  level: FemaleAlertLevel;
  title: string;
  text: string;
}

export interface AlertAck {
  key: string;
  ref: string;
  ackedAt: string;
}

/** Ressentis du wellness lus par l'alerte « baisse durable » (1-5, 5 = mieux). */
export interface MoodDay {
  day: IsoDay;
  energie: number | null;
  envie: number | null;
}

export interface FemaleAlertInputs {
  today: IsoDay;
  days: readonly CycleDay[];
  intake: FemaleIntake | null;
  wellness: readonly MoodDay[];
  acks?: readonly AlertAck[];
}

function dropOf(w: readonly MoodDay[], today: IsoDay, pick: (d: MoodDay) => number | null): { z: number; mean: number; habit: number } | null {
  const P = CYCLE_PARAMS;
  const winFrom = addDays(today, -(P.dropWindowDays - 1));
  const habitFrom = addDays(winFrom, -P.dropHabitDays);
  const win: number[] = [];
  const habit: number[] = [];
  for (const d of w) {
    const v = pick(d);
    if (v == null || !Number.isFinite(v)) continue;
    if (d.day >= winFrom && d.day <= today) win.push(v);
    else if (d.day >= habitFrom && d.day < winFrom) habit.push(v);
  }
  if (win.length < P.dropMinEntries || habit.length < P.dropMinEntries) return null;
  const m = win.reduce((a, b) => a + b, 0) / win.length;
  const h = meanSd(habit);
  return { z: (m - h.mean) / Math.max(h.sd, P.sdFloor), mean: m, habit: h.mean };
}

/** Alertes à montrer au coach, déjà filtrées par ses « C'est fait ». */
export function femaleAlerts(inp: FemaleAlertInputs): FemaleAlert[] {
  const P = CYCLE_PARAMS;
  const { today, intake } = inp;
  const episodes = periodEpisodes(inp.days);
  const out: FemaleAlert[] = [];

  // Pas de règles (sans contraception hormonale : elle supprime souvent les règles).
  if (intake && !intake.hormonal) {
    const last = lastPeriodStart(episodes, intake);
    if (last && daysBetween(last, today) >= P.noPeriodDays) {
      out.push({
        key: "no_period", ref: last, level: "medecin",
        title: `Pas de règles depuis ${daysBetween(last, today)} jours`,
        text: "Sans contraception hormonale, c'est un signe possible de manque d'énergie (RED-S). À vérifier avec elle (oubli de saisie ?), puis en parler et l'orienter vers un médecin.",
      });
    } else if (!last && intake.regularity === "none") {
      out.push({
        key: "no_period", ref: `intake:${intake.id}`, level: "medecin",
        title: "Pas de règles depuis 3 mois ou plus (bilan)",
        text: "Sans contraception hormonale, c'est un signe possible de manque d'énergie (RED-S). En parler avec elle et l'orienter vers un médecin.",
      });
    }
  }

  // Deux cycles de suite hors de 24-38 jours.
  if (!intake?.hormonal) {
    const lens = cycleLengths(episodes);
    const lastTwo = lens.slice(-2);
    if (lastTwo.length === 2 && lastTwo.every((c) => c.days < P.cycleMin || c.days > P.cycleMax)) {
      out.push({
        key: "cycle_length", ref: lastTwo[1].start, level: "medecin",
        title: `Cycles de ${lastTwo[0].days} et ${lastTwo[1].days} jours`,
        text: `Deux cycles de suite en dehors de ${P.cycleMin}-${P.cycleMax} jours. À vérifier avec elle (règles oubliées dans le wellness ?), puis l'orienter vers un médecin si c'est confirmé.`,
      });
    }
  }

  // Règles de plus de 8 jours (60 derniers jours).
  const longEp = [...episodes].reverse().find((e) => e.days > P.periodMaxDays && daysBetween(e.end, today) <= 60);
  if (longEp) {
    out.push({
      key: "long_period", ref: longEp.start, level: "medecin",
      title: `Règles de ${longEp.days} jours`,
      text: `Au-delà de ${P.periodMaxDays} jours, à faire voir par un médecin (risque de manque de fer).`,
    });
  }

  // Énergie et envie nettement sous l'habitude depuis 3 semaines.
  const en = dropOf(inp.wellness, today, (d) => d.energie);
  const ev = dropOf(inp.wellness, today, (d) => d.envie);
  if (en && ev && en.z <= P.dropZ && ev.z <= P.dropZ) {
    out.push({
      key: "energy_drop", ref: "energy", level: "vigilance",
      title: "Énergie et envie sous l'habitude depuis 3 semaines",
      text: `Énergie ${fr(en.mean)} (habitude ${fr(en.habit)}), envie ${fr(ev.mean)} (habitude ${fr(ev.habit)}). Baisse qui dure : en parler avec elle (charge, alimentation, sommeil, cycle).`,
    });
  }

  // Fuites urinaires : saisies récentes, sinon le bilan.
  const leakFrom = addDays(today, -(P.leakDays - 1));
  const leakDays = inp.days.filter((d) => d.day >= leakFrom && d.day <= today && d.tags.includes("leak"));
  if (leakDays.length > 0) {
    const lastLeak = sortDays(leakDays)[leakDays.length - 1].day;
    out.push({
      key: "leak", ref: lastLeak.slice(0, 7), level: "kine",
      title: `Fuite urinaire à l'effort notée ${leakDays.length === 1 ? "1 fois" : `${leakDays.length} fois`} ce mois-ci`,
      text: "Adapter les sauts, la course et les charges lourdes ; proposer une kiné ou une sage-femme spécialisée du périnée.",
    });
  } else if (intake && (intake.urinaryLeaks !== "never" || intake.pelvicHeaviness)) {
    const what = [intake.urinaryLeaks !== "never" ? `fuites urinaires (${intake.urinaryLeaks === "often" ? "souvent" : "parfois"})` : null, intake.pelvicHeaviness ? "pesanteur dans le bas-ventre" : null].filter(Boolean).join(", ");
    out.push({
      key: "leak", ref: `intake:${intake.id}`, level: "kine",
      title: `Bilan : ${what}`,
      text: "Vigilance technique sur les sauts, la course et les charges lourdes ; proposer une kiné ou une sage-femme spécialisée du périnée.",
    });
  }

  // Signes du bilan à montrer à un médecin.
  if (intake && (intake.painfulPeriods || intake.heavyBleeding || intake.intermenstrual)) {
    const signs = [
      intake.painfulPeriods ? "règles qui l'empêchent de s'entraîner ou de travailler" : null,
      intake.heavyBleeding ? "protection changée en moins de 2 h" : null,
      intake.intermenstrual ? "saignements entre les règles" : null,
    ].filter(Boolean).join(", ");
    out.push({
      key: "intake_signs", ref: `intake:${intake.id}`, level: "medecin",
      title: "Bilan : signes à montrer à un médecin",
      text: `${signs[0].toUpperCase()}${signs.slice(1)}. L'encourager à consulter (médecin, gynécologue ou sage-femme).`,
    });
  }

  const acks = inp.acks ?? [];
  // « C'est fait » : vaut pour l'épisode ; la baisse d'énergie, sans épisode, se tait 28 jours.
  return out.filter((a) => !acks.some((k) => k.key === a.key && (
    a.key === "energy_drop" ? isIsoDay(k.ackedAt.slice(0, 10)) && daysBetween(k.ackedAt.slice(0, 10), today) < P.muteDays : k.ref === a.ref
  )));
}

/** Repère enregistré par « C'est fait » : l'épisode, ou le jour pour la baisse d'énergie (rappel 28 jours plus tard). */
export function ackRefOf(a: FemaleAlert, today: IsoDay): string {
  return a.key === "energy_drop" ? today : a.ref;
}

export const ALERT_LEVEL_LABEL: Record<FemaleAlertLevel, string> = {
  medecin: "Médecin",
  vigilance: "Vigilance",
  kine: "Kiné",
};
