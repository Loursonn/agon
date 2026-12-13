/**
 * « Toutes les semaines » d'un enchaînement (Planning coach) : propose le même
 * enchaînement les semaines suivantes, même jour de la semaine, jusqu'à la fin
 * du cycle.
 *
 * - muscu : la même séance du programme (clé stable) ; si elle n'est pas là
 *   cette semaine-là, l'enchaînement ne s'affiche simplement pas ;
 * - énergie : l'assignation de la même séance (même `energy_session_id`) posée
 *   ce jour-là ; absente → l'élément est retiré cette semaine-là ;
 * - une semaine qui garde moins de 2 séances est sautée.
 * Pur, testé.
 */
import { addDays, type IsoDay } from "@shared/domain/dates";
import type { ChainItem } from "@shared/domain/sessionChains";

export interface RepeatEnergyRow {
  id: string;
  day: IsoDay;
  energySessionId: string;
}

export function repeatChainWeekly(p: {
  day: IsoDay;
  until: IsoDay;
  items: ChainItem[];
  /** Séance énergie (`energy_session_id`) de chaque assignation liée, par id d'assignation. */
  energySessionOf: ReadonlyMap<string, string>;
  /** Assignations énergie de l'athlète après `day`. */
  futureEnergy: readonly RepeatEnergyRow[];
}): { day: IsoDay; items: ChainItem[] }[] {
  const out: { day: IsoDay; items: ChainItem[] }[] = [];
  for (let d = addDays(p.day, 7); d <= p.until; d = addDays(d, 7)) {
    const used = new Set<string>();
    const items: ChainItem[] = [];
    for (const it of p.items) {
      if (it.kind === "workout") { items.push({ ...it }); continue; }
      const es = it.assignmentId ? p.energySessionOf.get(it.assignmentId) : undefined;
      const hit = es ? p.futureEnergy.find((r) => r.day === d && r.energySessionId === es && !used.has(r.id)) : undefined;
      if (!hit) continue;
      used.add(hit.id);
      items.push({ ...it, assignmentId: hit.id });
    }
    if (items.length >= 2) {
      // L'échauffement ne vaut que si la première séance est restée en tête.
      const first = p.items[0];
      const firstKept = items[0] && items[0].kind === first.kind && (first.kind === "workout" ? items[0].sessionId === first.sessionId : true);
      out.push({ day: d, items: items.map((it, i) => ({ ...it, warmup: i === 0 && firstKept ? !!first.warmup : false })) });
    }
  }
  return out;
}
