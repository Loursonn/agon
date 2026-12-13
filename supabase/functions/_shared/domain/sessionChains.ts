/**
 * Séances enchaînées (table `session_chains`, migration 20261213180000).
 *
 * Le coach relie 2 ou 3 séances d'un même jour, dans un ordre donné. Chaque
 * séance est désignée par une clé qui survit aux déplacements :
 *   - muscu : `workout:<id de la séance du programme>` sur le jour du lien ;
 *   - énergie : `energy:<id de l'assignation>`.
 *
 * Règles (pures, partagées coach / athlète / montre) :
 *   - une séance qui n'est plus ce jour-là est ignorée ; un enchaînement qui
 *     garde moins de 2 séances présentes ne s'affiche pas ;
 *   - un enchaînement compte pour UNE séance dans les compteurs (décision
 *     Hugo, 13/12/2026), la charge reste celle de chaque séance ;
 *   - sur la montre, chaque séance est préfixée « 1/2 », « 2/2 »…
 */

export type ChainItemKind = "workout" | "energy";

export interface ChainItemRef {
  kind: ChainItemKind;
  /** Muscu : id de la séance du programme (`workout_logs.session_id`). */
  sessionId?: string;
  /** Énergie : `energy_session_assignments.id`. */
  assignmentId?: string;
}

export interface ChainItem extends ChainItemRef {
  /** Échauffement de la séance suivante (premier élément seulement). */
  warmup?: boolean;
  /** Minutes de récup avant cette séance (à partir du 2e élément). */
  restBeforeMin?: number | null;
}

export interface SessionChain {
  id: string;
  athleteId: string;
  /** « YYYY-MM-DD ». */
  day: string;
  items: ChainItem[];
}

/** Clé d'une séance : « workout:<sessionId> » ou « energy:<assignmentId> ». */
export function chainItemKey(ref: ChainItemRef): string {
  return ref.kind === "workout" ? `workout:${ref.sessionId ?? ""}` : `energy:${ref.assignmentId ?? ""}`;
}

export function workoutKey(sessionId: string): string {
  return `workout:${sessionId}`;
}

export function energyKey(assignmentId: string): string {
  return `energy:${assignmentId}`;
}

/** Ligne brute (`items` jsonb) → enchaînement typé ; éléments illisibles écartés. */
export function parseChainItems(raw: unknown): ChainItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ChainItem[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>;
    if (r.kind === "workout" && typeof r.sessionId === "string" && r.sessionId) {
      out.push({ kind: "workout", sessionId: r.sessionId, warmup: r.warmup === true, restBeforeMin: numOrNull(r.restBeforeMin) });
    } else if (r.kind === "energy" && typeof r.assignmentId === "string" && r.assignmentId) {
      out.push({ kind: "energy", assignmentId: r.assignmentId, warmup: r.warmup === true, restBeforeMin: numOrNull(r.restBeforeMin) });
    }
  }
  return out;
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Un enchaînement tel qu'affiché : seulement les séances présentes ce jour-là. */
export interface ActiveChain {
  id: string;
  day: string;
  items: ChainItem[];
  keys: string[];
}

/**
 * Enchaînements à afficher pour un jour. `presentKeys` : clés des séances
 * présentes ce jour-là (muscu non annulée, prévue ou projetée ; énergie
 * planifiée ce jour). Un enchaînement réduit à moins de 2 séances disparaît.
 */
export function activeChainsForDay(
  chains: readonly SessionChain[],
  day: string,
  presentKeys: ReadonlySet<string>,
): ActiveChain[] {
  const taken = new Set<string>();
  const out: ActiveChain[] = [];
  for (const c of chains) {
    if (c.day !== day) continue;
    const items = c.items.filter((it) => {
      const k = chainItemKey(it);
      return presentKeys.has(k) && !taken.has(k);
    });
    if (items.length < 2) continue;
    const keys = items.map(chainItemKey);
    keys.forEach((k) => taken.add(k));
    out.push({ id: c.id, day, items, keys });
  }
  return out;
}

/** Index clé → (enchaînement, position 1-based, total) pour un jour. */
export interface ChainSlot {
  chain: ActiveChain;
  position: number;
  total: number;
  item: ChainItem;
}

export function chainSlotsByKey(active: readonly ActiveChain[]): Map<string, ChainSlot> {
  const m = new Map<string, ChainSlot>();
  for (const chain of active) {
    chain.items.forEach((item, i) => {
      m.set(chain.keys[i], { chain, position: i + 1, total: chain.items.length, item });
    });
  }
  return m;
}

/**
 * Nombre de séances d'un jour une fois les enchaînements comptés pour une :
 * `count - Σ (séances de l'enchaînement - 1)`, sur les séances listées.
 * `keys` : séances comptées (après les filtres propres au compteur).
 */
export function countWithChains(keys: readonly string[], active: readonly ActiveChain[]): number {
  const set = new Set(keys);
  let n = set.size;
  for (const c of active) {
    const inCount = c.keys.filter((k) => set.has(k)).length;
    if (inCount > 1) n -= inCount - 1;
  }
  return n;
}

/**
 * Séances faites d'un jour, un enchaînement comptant pour une séance faite
 * quand TOUTES ses séances le sont. `doneKeys` : séances faites ce jour-là.
 */
export function countDoneWithChains(doneKeys: readonly string[], active: readonly ActiveChain[]): number {
  const done = new Set(doneKeys);
  const chained = new Set(active.flatMap((c) => c.keys));
  let n = [...done].filter((k) => !chained.has(k)).length;
  for (const c of active) if (c.keys.every((k) => done.has(k))) n += 1;
  return n;
}

/**
 * Ordre d'affichage d'une journée : les séances d'un enchaînement se suivent
 * dans leur ordre, à la place de la première d'entre elles ; le reste garde
 * l'ordre reçu.
 */
export function orderWithChains<T>(items: readonly T[], keyOf: (t: T) => string, active: readonly ActiveChain[]): T[] {
  const slots = chainSlotsByKey(active);
  const byKey = new Map(items.map((t) => [keyOf(t), t] as const));
  const done = new Set<string>();
  const out: T[] = [];
  for (const t of items) {
    const k = keyOf(t);
    if (done.has(k)) continue;
    const slot = slots.get(k);
    if (!slot) { out.push(t); done.add(k); continue; }
    for (const ck of slot.chain.keys) {
      const ct = byKey.get(ck);
      if (ct && !done.has(ck)) { out.push(ct); done.add(ck); }
    }
  }
  return out;
}

/** Préfixe montre : « 1/2 », « 2/3 »… ; `null` hors enchaînement. */
export function watchPrefix(slot: ChainSlot | undefined | null): string | null {
  return slot ? `${slot.position}/${slot.total}` : null;
}

/** Nom envoyé à la montre : « 1/2 Pliométrie basse ». */
export function watchName(name: string, slot: ChainSlot | undefined | null): string {
  const p = watchPrefix(slot);
  return p ? `${p} ${name}` : name;
}

/** Durée totale indicative (minutes) : séances + récups ; `null` si une durée manque. */
export function chainTotalMinutes(durations: readonly (number | null)[], items: readonly ChainItem[]): number | null {
  if (durations.some((d) => d == null)) return null;
  const rest = items.reduce((s, it, i) => s + (i > 0 ? it.restBeforeMin ?? 0 : 0), 0);
  return (durations as number[]).reduce((s, d) => s + d, 0) + rest;
}
