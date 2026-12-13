/**
 * Frise wellness du coach (Retours › Wellness › Détails) : une colonne par
 * jour (7 j, 28 j) ou par semaine lundi → dimanche (3 mois), alignée pour
 * toutes les bandes — ressenti, douleur, courbatures, malade, alertes.
 * Pur, testé. Une mesure absente reste null (affichée « — »).
 */
import { addDays, type IsoDay } from "@shared/domain/dates";
import { WELLNESS_ITEM_LABEL, wellnessScore, type WellnessHistory } from "@shared/domain/wellness";
import { LIGHT_PARAMS } from "@shared/domain/wellnessLight";
import { bodyZoneLabel } from "./bodyZones";
import { GRID_ITEMS, itemGrid, painByDay, type GridItem } from "./coachWellness";

/** Nombre de jours (7, 28, 90 ou la durée d'un ou plusieurs cycles). */
export type TimelineSpan = number;
export type Tone = "green" | "orange" | "red";

export interface TimelineColumn {
  /** Premier et dernier jour couverts (identiques en vue jour). */
  from: IsoDay;
  to: IsoDay;
  /** Jours avec une saisie wellness. */
  entries: number;
  /** Score ressenti /100 (moyenne sur la semaine en vue semaine). */
  score: number | null;
  /** Notes des 6 questions /5 (moyennes en vue semaine). */
  items: Record<GridItem, number | null>;
  /** Douleur du matin 0-10 (la plus forte de la semaine en vue semaine). */
  pain: number | null;
  painTone: Tone | null;
  /** Zones douloureuses, la plus forte d'abord. */
  painZones: string[];
  /** Courbatures : niveau max 1-3, jours concernés, zones. */
  domsLevel: 1 | 2 | 3 | null;
  domsDays: number;
  domsZones: string[];
  /** Séances de la veille rattachées aux courbatures (sans doublon). */
  domsWorkouts: string[];
  sickDays: number;
  /** Écart à l'habitude d'une des 6 questions : orange (z < −1,5), rouge (z < −2). */
  alert: "orange" | "red" | null;
  alertTexts: string[];
}

export interface Timeline {
  mode: "day" | "week";
  columns: TimelineColumn[];
}

const ITEM_NAME: Record<GridItem, string> = { ...WELLNESS_ITEM_LABEL, envie: "Envie de s’entraîner" };
const ALERT_Z = -1.5;
const RED_Z = -2;

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fr1 = (x: number) => x.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

function mondayOf(day: IsoDay): IsoDay {
  return addDays(day, -((new Date(day + "T12:00:00").getDay() + 6) % 7));
}

/** Une colonne par jour sur `span` jours (7, 28), ou par semaine sur 13 semaines (90). */
export function wellnessTimeline(h: WellnessHistory, today: IsoDay, span: TimelineSpan): Timeline {
  const weekly = span > 35;
  const first = weekly ? mondayOf(addDays(today, -(Math.ceil(span / 7) * 7 - 1))) : addDays(today, -(span - 1));
  const last = weekly ? addDays(mondayOf(today), 6) : today;
  const nDays = Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1;

  // Écart à l'habitude : z de chaque question sur au moins 28 jours de recul.
  const gridDays = Math.max(nDays, 28);
  const grid = itemGrid(h, last, gridDays);
  const zByDay = new Map<IsoDay, Array<{ item: GridItem; value: number; z: number; mean: number }>>();
  for (const row of grid) {
    for (const c of row.cells) {
      if (c.z == null || c.value == null || row.mean == null || c.z >= ALERT_Z) continue;
      const list = zByDay.get(c.day) ?? [];
      list.push({ item: row.item, value: c.value, z: c.z, mean: row.mean });
      zByDay.set(c.day, list);
    }
  }
  const pains = new Map(painByDay(h, last, nDays).map((p) => [p.day, p]));

  const dayCols: TimelineColumn[] = Array.from({ length: nDays }, (_, i) => {
    const day = addDays(first, i);
    const e = h[day];
    const p = pains.get(day);
    const levels = Object.entries(e?.domsLevels ?? {}).filter(([, l]) => l != null) as Array<[string, 1 | 2 | 3]>;
    const zs = (zByDay.get(day) ?? []).sort((a, b) => a.z - b.z);
    const items = Object.fromEntries(GRID_ITEMS.map((it) => [it, e ? (it === "envie" ? e.envie : e.items[it] ?? null) : null])) as Record<GridItem, number | null>;
    return {
      from: day,
      to: day,
      entries: e ? 1 : 0,
      score: wellnessScore(e ?? null),
      items,
      pain: p?.pain ?? null,
      painTone: p?.light ?? null,
      painZones: (p?.zones ?? []).map((z) => `${z.label} ${z.level}/10`),
      domsLevel: levels.length ? (Math.max(...levels.map(([, l]) => l)) as 1 | 2 | 3) : null,
      domsDays: levels.length ? 1 : 0,
      domsZones: levels.sort((a, b) => b[1] - a[1]).map(([id]) => bodyZoneLabel(id)),
      domsWorkouts: levels.length && e?.domsWorkout?.name ? [e.domsWorkout.name] : [],
      sickDays: e?.sick ? 1 : 0,
      alert: zs.length ? (zs[0].z < RED_Z ? "red" : "orange") : null,
      alertTexts: zs.map((z) => `${ITEM_NAME[z.item]} ${fr1(z.value)}/5 (habitude ${fr1(z.mean)})`),
    };
  });

  if (!weekly) return { mode: "day", columns: dayCols };

  const weeks: TimelineColumn[] = [];
  for (let i = 0; i < dayCols.length; i += 7) {
    const w = dayCols.slice(i, i + 7);
    const toneRank = (t: Tone | null) => (t === "red" ? 3 : t === "orange" ? 2 : t === "green" ? 1 : 0);
    const painCol = w.reduce<TimelineColumn | null>((best, c) => (c.pain != null && (best?.pain == null || c.pain > best.pain) ? c : best), null);
    const worstTone = w.reduce<Tone | null>((t, c) => (toneRank(c.painTone) > toneRank(t) ? c.painTone : t), null);
    const domsZones = [...new Set(w.flatMap((c) => c.domsZones))];
    const levels = w.map((c) => c.domsLevel).filter((l): l is 1 | 2 | 3 => l != null);
    const alerts = w.filter((c) => c.alert);
    weeks.push({
      from: w[0].from,
      to: w[w.length - 1].to,
      entries: w.reduce((n, c) => n + c.entries, 0),
      score: mean(w.map((c) => c.score).filter((s): s is number => s != null)),
      items: Object.fromEntries(GRID_ITEMS.map((it) => [it, mean(w.map((c) => c.items[it]).filter((v): v is number => v != null))])) as Record<GridItem, number | null>,
      pain: painCol?.pain ?? null,
      painTone: worstTone,
      painZones: painCol?.painZones ?? [],
      domsLevel: levels.length ? (Math.max(...levels) as 1 | 2 | 3) : null,
      domsDays: w.reduce((n, c) => n + c.domsDays, 0),
      domsZones,
      domsWorkouts: [...new Set(w.flatMap((c) => c.domsWorkouts))],
      sickDays: w.reduce((n, c) => n + c.sickDays, 0),
      alert: alerts.some((c) => c.alert === "red") ? "red" : alerts.length ? "orange" : null,
      alertTexts: alerts.length ? [`${alerts.length} jour${alerts.length > 1 ? "s" : ""} sous l’habitude`] : [],
    });
  }
  return { mode: "week", columns: weeks };
}

/** Seuil de douleur du feu (pointillé de la courbe). */
export const PAIN_SIGNAL = LIGHT_PARAMS.painMin;
