/**
 * « Le cycle en un coup d'œil » (frise du coach) : une colonne par semaine,
 * une accolade par bloc, et le décalage d'un bloc avec ceux qui le suivent.
 * Calcul pur, testé ; les lectures et les écritures sont dans `src/api`.
 *
 * La base ne stocke que la décharge (`is_deload`) : la mise en route et les
 * semaines de tests sont déduites.
 */
import { addDays, type IsoDay } from "@shared/domain/dates";
import type { SessionLoad, YoxxMinutes } from "@shared/domain/trainingLoad";
import { mondayOf } from "@/lib/trainingLoadWeek";

interface Period { id: string; name: string; start_date: IsoDay; end_date: IsoDay }
export interface GlanceMeso extends Period { macrocycle_id: string }
export interface GlanceCycle extends Period { mesocycle_id: string | null }
export interface GlanceMicro { id: string; cycle_id: string; start_date: IsoDay; end_date: IsoDay; is_deload: boolean }
export interface GlanceTree {
  macrocycles: Period[];
  mesocycles: GlanceMeso[];
  cycles: GlanceCycle[];
  microcycles: GlanceMicro[];
}
export interface GlanceEvent { id: string; label: string; day: IsoDay; kind: "test" | "competition" }

const covers = (p: { start_date: IsoDay; end_date: IsoDay }, day: IsoDay) => p.start_date <= day && p.end_date >= day;
const overlaps = (p: { start_date: IsoDay; end_date: IsoDay }, from: IsoDay, to: IsoDay) => p.start_date <= to && p.end_date >= from;
const byStart = (a: Period, b: Period) => a.start_date.localeCompare(b.start_date);
const weeksBetween = (a: IsoDay, b: IsoDay) => Math.round((Date.parse(b) - Date.parse(a)) / (7 * 86_400_000));

// ── Plage affichée ───────────────────────────────────────────────────────────

export type GlanceScope = "prep" | "cycle";
export interface GlanceRange {
  label: string;
  /** Lundi de la première semaine. */
  from: IsoDay;
  /** Dimanche de la dernière semaine. */
  to: IsoDay;
  weeks: number;
  /** Aucune période définie : cette semaine et la suivante. */
  fallback: boolean;
}

/** Au-delà d'un an, la plage s'arrête : lecture et affichage bornés. */
export const MAX_GLANCE_WEEKS = 53;

/**
 * Préparation (macrocycle) ou cycle du jour, jusqu'à sa fin définie ; à défaut
 * le prochain à venir ; sans rien, deux semaines.
 */
export function glanceRange(tree: GlanceTree, today: IsoDay, scope: GlanceScope): GlanceRange {
  const pick = (list: Period[]) => {
    const sorted = [...list].sort(byStart);
    return sorted.filter((p) => covers(p, today)).pop() ?? sorted.find((p) => p.start_date > today) ?? null;
  };
  const p = scope === "prep" ? (pick(tree.macrocycles) ?? pick(tree.cycles)) : (pick(tree.cycles) ?? pick(tree.macrocycles));
  if (!p) {
    const from = mondayOf(today);
    return { label: "Deux prochaines semaines", from, to: addDays(from, 13), weeks: 2, fallback: true };
  }
  const first = mondayOf(p.start_date);
  const last = mondayOf(p.end_date);
  // Très longue préparation : la fenêtre garde la semaine en cours.
  const total = weeksBetween(first, last) + 1;
  const skip = total > MAX_GLANCE_WEEKS
    ? Math.min(total - MAX_GLANCE_WEEKS, Math.max(0, weeksBetween(first, mondayOf(today)) - 4))
    : 0;
  const from = addDays(first, skip * 7);
  const weeks = Math.min(total, MAX_GLANCE_WEEKS);
  return { label: p.name, from, to: addDays(from, weeks * 7 - 1), weeks, fallback: false };
}

// ── Semaines et blocs ────────────────────────────────────────────────────────

export type WeekKind = "start" | "load" | "deload" | "test" | "race";

export interface GlanceWeek {
  monday: IsoDay;
  sunday: IsoDay;
  /** Rang dans son bloc (1..n), `null` hors bloc. */
  rank: number | null;
  /** Vide hors bloc et sans événement : rien n'est planifié. */
  kinds: WeekKind[];
  microId: string | null;
  isCurrent: boolean;
  events: GlanceEvent[];
}
export interface GlanceBlock {
  /** `null` : semaines sans bloc. */
  id: string | null;
  level: "cycle" | "mesocycle" | null;
  name: string;
  /** Index de la première semaine affichée. */
  at: number;
  span: number;
}

export function glanceWeeks(tree: GlanceTree, range: GlanceRange, events: GlanceEvent[], today: IsoDay): { weeks: GlanceWeek[]; blocks: GlanceBlock[] } {
  const firstDay = firstWeeks(tree);
  const bareMesos = tree.mesocycles.filter((m) => !tree.cycles.some((c) => c.mesocycle_id === m.id));
  const weeks: GlanceWeek[] = [];
  const blocks: GlanceBlock[] = [];
  for (let i = 0; i < range.weeks; i++) {
    const monday = addDays(range.from, i * 7);
    const sunday = addDays(monday, 6);
    // Deux blocs la même semaine : celui qui commence le plus tard l'emporte.
    const last = <T extends Period>(list: T[]) => list.filter((p) => overlaps(p, monday, sunday)).sort(byStart).pop() ?? null;
    const cycle = last(tree.cycles);
    // Un méso découpé en cycles a ses semaines vides : pas d'accolade à sa place.
    const block = cycle ?? last(bareMesos);
    const micro = cycle ? tree.microcycles.find((m) => m.cycle_id === cycle.id && overlaps(m, monday, sunday)) ?? null : null;
    const evs = events.filter((e) => e.day >= monday && e.day <= sunday).sort((a, b) => a.day.localeCompare(b.day));

    const kinds: WeekKind[] = [];
    if (evs.some((e) => e.kind === "competition")) kinds.push("race");
    if (evs.some((e) => e.kind === "test")) kinds.push("test");
    if (micro?.is_deload) kinds.push("deload");
    if (block && kinds.length === 0) kinds.push(firstDay.has(monday) ? "start" : "load");

    weeks.push({
      monday, sunday, kinds, events: evs,
      rank: block ? weeksBetween(mondayOf(block.start_date), monday) + 1 : null,
      microId: micro?.id ?? null,
      isCurrent: monday === mondayOf(today),
    });
    const prev = blocks[blocks.length - 1];
    if (prev && prev.id === (block?.id ?? null)) prev.span++;
    else blocks.push({ id: block?.id ?? null, level: cycle ? "cycle" : block ? "mesocycle" : null, name: block?.name ?? "", at: i, span: 1 });
  }
  return { weeks, blocks };
}

/** Mise en route : première semaine du premier bloc de chaque préparation. */
function firstWeeks(tree: GlanceTree): Set<IsoDay> {
  const out = new Set<IsoDay>();
  for (const m of tree.macrocycles) {
    const mesos = tree.mesocycles.filter((x) => x.macrocycle_id === m.id).sort(byStart);
    const ids = new Set(mesos.map((x) => x.id));
    const cycles = tree.cycles.filter((c) => c.mesocycle_id && ids.has(c.mesocycle_id)).sort(byStart);
    const first = cycles[0] ?? mesos[0];
    if (first) out.add(mondayOf(first.start_date));
  }
  return out;
}

// ── Prévu de la semaine ──────────────────────────────────────────────────────

export interface GlancePlan {
  /** Minutes prévues par zone YOXX (course, ergos, séances mixtes) ; `null` si rien de chiffrable. */
  minutes: YoxxMinutes | null;
  /** Points prévus par type de séance. */
  volume: { endurance: number; mixed: number; strength: number };
  /** Total prévu ; `null` si rien de chiffrable. */
  points: number | null;
  /** Séance la plus exigeante de la semaine parmi celles qui montent en Zone 2 ou 3, et les mixtes. */
  key: SessionLoad | null;
}

export function glancePlan(sessions: readonly SessionLoad[]): GlancePlan {
  const minutes: YoxxMinutes = [0, 0, 0];
  const volume = { endurance: 0, mixed: 0, strength: 0 };
  let points: number | null = null;
  let key: SessionLoad | null = null;
  for (const s of sessions) {
    if (s.planned === null) continue;
    points = (points ?? 0) + s.planned;
    volume[s.focus] += s.planned;
    const m = s.plannedMinutes;
    if (m) for (let i = 0; i < 3; i++) minutes[i] += m[i];
    const hard = s.focus === "mixed" || (s.focus === "endurance" && !!m && m[1] + m[2] > 0);
    if (hard && s.planned > (key?.planned ?? 0)) key = s;
  }
  return { minutes: minutes[0] + minutes[1] + minutes[2] > 0 ? minutes : null, volume, points, key };
}

// ── Décaler un bloc ──────────────────────────────────────────────────────────

export interface ShiftCycle { id: string; name: string; start: IsoDay; end: IsoDay; deloadRanks: number[] }
export interface ShiftParent { level: "mesocycles" | "macrocycles"; id: string; start: IsoDay; end: IsoDay }
export type BlockShift =
  | { ok: false; reason: string }
  | {
      ok: true;
      /** `extend` : bloc commencé, seule sa fin bouge. */
      mode: "move" | "extend";
      /** À écrire dans cet ordre (jamais deux blocs superposés en cours de route). */
      cycles: ShiftCycle[];
      parents: ShiftParent[];
      /** Nombre de blocs qui suivent le mouvement. */
      followers: number;
    };

/**
 * Décale un cycle d'une ou plusieurs semaines avec tous ceux qui le suivent
 * dans la même préparation. Un cycle commencé garde son début (semaines déjà
 * faites) : il s'allonge ou se raccourcit. Les semaines de décharge gardent
 * leur rang dans le bloc.
 */
export function planBlockShift(tree: GlanceTree, cycleId: string, delta: number, today: IsoDay): BlockShift {
  const cycle = tree.cycles.find((c) => c.id === cycleId);
  if (!cycle || delta === 0) return { ok: false, reason: "Bloc introuvable." };
  const meso = tree.mesocycles.find((m) => m.id === cycle.mesocycle_id) ?? null;
  const macro = meso ? tree.macrocycles.find((m) => m.id === meso.macrocycle_id) ?? null : null;
  const started = cycle.start_date <= today;
  if (cycle.end_date < today) return { ok: false, reason: "Ce bloc est terminé." };

  const mesoIds = new Set(macro ? tree.mesocycles.filter((m) => m.macrocycle_id === macro.id).map((m) => m.id) : []);
  const siblings = tree.cycles
    .filter((c) => (macro ? c.mesocycle_id !== null && mesoIds.has(c.mesocycle_id) : c.mesocycle_id === null))
    .sort(byStart);
  const later = siblings.filter((c) => c.id !== cycle.id && c.start_date > cycle.start_date);
  const move = (d: IsoDay) => addDays(d, delta * 7);

  if (started) {
    if (move(cycle.end_date) < addDays(mondayOf(today), 6)) return { ok: false, reason: "Le bloc doit couvrir au moins la semaine en cours." };
  } else {
    const start = move(cycle.start_date);
    if (start <= today) return { ok: false, reason: "Le bloc commencerait dans le passé." };
    const before = siblings.filter((c) => c.id !== cycle.id && c.start_date <= cycle.start_date).pop();
    if (before && before.end_date >= start) return { ok: false, reason: `« ${before.name} » occupe déjà cette semaine.` };
  }
  if (later.some((c) => overlaps(c, cycle.start_date, cycle.end_date))) return { ok: false, reason: "Deux blocs se chevauchent déjà : corrige leurs dates d'abord." };

  const deloadRanks = (c: GlanceCycle) => tree.microcycles
    .filter((m) => m.cycle_id === c.id && m.is_deload)
    .map((m) => weeksBetween(mondayOf(c.start_date), mondayOf(m.start_date)) + 1);
  const moved: ShiftCycle[] = [
    { id: cycle.id, name: cycle.name, start: started ? cycle.start_date : move(cycle.start_date), end: move(cycle.end_date), deloadRanks: deloadRanks(cycle) },
    ...later.map((c) => ({ id: c.id, name: c.name, start: move(c.start_date), end: move(c.end_date), deloadRanks: deloadRanks(c) })),
  ];

  // Parents : un méso dont tous les cycles bougent se décale en entier ; sinon
  // seule sa fin suit. La préparation s'étend si besoin, sans jamais raccourcir.
  const parents: ShiftParent[] = [];
  const newOf = new Map(moved.map((c) => [c.id, c]));
  let maxEnd = macro?.end_date ?? "";
  if (macro) {
    for (const m of tree.mesocycles.filter((x) => mesoIds.has(x.id)).sort(byStart)) {
      const own = siblings.filter((c) => c.mesocycle_id === m.id);
      const whole = own.length > 0 ? own.every((c) => newOf.has(c.id) && !(started && c.id === cycle.id)) : m.start_date > cycle.start_date;
      let start = m.start_date, end = m.end_date;
      if (whole) { start = move(start); end = move(end); }
      else if (own.some((c) => newOf.has(c.id))) {
        const ownEnd = own.map((c) => newOf.get(c.id)?.end ?? c.end_date).sort().pop()!;
        // Plus tôt : la fin suit, sinon le méso suivant (avancé) le chevaucherait.
        const wanted = delta < 0 ? move(end) : end;
        end = ownEnd > wanted ? ownEnd : wanted;
      }
      if (start !== m.start_date || end !== m.end_date) parents.push({ level: "mesocycles", id: m.id, start, end });
      if (end > maxEnd) maxEnd = end;
    }
    if (maxEnd > macro.end_date) parents.push({ level: "macrocycles", id: macro.id, start: macro.start_date, end: maxEnd });
  }
  return {
    ok: true, mode: started ? "extend" : "move", followers: later.length, parents,
    cycles: delta > 0 ? [...moved].reverse() : moved,
  };
}
