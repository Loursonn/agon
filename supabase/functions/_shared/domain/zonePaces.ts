/**
 * Zones d'un athlète avec leur FC **et** leur allure (décision d'Hugo, 29/12/2026).
 *
 * - « 6 zones » : Z1, Z2, Z3, Z4a, Z4b, Z5 en FC, plus Z6 (sprint) en allure
 *   seulement : un sprint est trop court pour que la FC suive. En base c'est un
 *   modèle `custom` à 5 bornes ; il remplace le 7 zones pour les nouveaux réglages.
 * - « 5 zones » (méthode Rivet) : mêmes allures, le seuil n'est coupé qu'en allure.
 *
 * Bornes et sources : `docs/PROPOSITION_ZONES_6.md`. Pur ; une allure
 * incalculable vaut `null` (« — »), jamais un chiffre inventé.
 */
import { validBounds } from "./hrZones.ts";
import { isVcEstimated, VC_FROM_VMA_FACTOR } from "./vcEstimate.ts";

type Refs = Readonly<Record<string, number>>;

/** Nombre de zones FC du modèle « 6 zones » (Z4a et Z4b comptées à part, sans Z6). */
export const SIX_MODEL_HR_ZONES = 6;

/** Bornes basses de Z2, Z3, Z4a, Z4b et Z5, en part de la FC max. */
export const SIX_ZONE_PCTS = [0.65, 0.72, 0.8, 0.87, 0.95] as const;

/** Bornes basses (bpm) du modèle 6 zones ; `null` sans FC max. */
export function sixZoneBounds(fcmax: number | null | undefined): number[] | null {
  if (!fcmax || !Number.isFinite(fcmax) || fcmax <= 0) return null;
  return validBounds(SIX_ZONE_PCTS.map((p) => fcmax * p));
}

const SIX_TAGS = ["Z1", "Z2", "Z3", "Z4a", "Z4b", "Z5"] as const;

/** Étiquette courte de la zone `zone` (1..n) : « Z4a » en 6 zones, « Z4 » sinon. */
export function zoneTag(zone: number, n: number): string {
  return (n === SIX_MODEL_HR_ZONES ? SIX_TAGS[zone - 1] : undefined) ?? `Z${zone}`;
}

export interface ZonePace {
  tag: string;
  /** Nom affiché quand la ligne n'a pas de zone FC (Z6) ou coupe une zone FC (seuil bas / haut). */
  label: string;
  /** Zone FC correspondante (1..n), `null` pour le sprint. */
  hrZone: number | null;
  loKmh: number | null;
  /** `null` = pas de plafond (ou non calculable). */
  hiKmh: number | null;
}

/** Bornes d'allure communes aux deux modèles, en part de la VC. */
const VC_EDGES = [0.6, 0.75, 0.84, 0.9, 0.97, 1.03] as const;

const pos = (v: number | null | undefined): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;

/** Vitesse à VO₂max : la VMA, sinon estimée depuis la VC. `null` si elle contredit la VC. */
export function vo2maxSpeed(refs: Refs | null | undefined): { kmh: number; estimated: boolean } | null {
  const vc = pos(refs?.VC);
  const vma = pos(refs?.VMA);
  const kmh = vma ?? (vc ? vc / VC_FROM_VMA_FACTOR : null);
  if (!kmh || !vc || kmh <= vc * VC_EDGES[5]) return null;
  return { kmh, estimated: !vma };
}

/**
 * Allure de chaque zone d'un modèle à `n` zones FC (5 ou 6) depuis la VC.
 * `null` sans VC, ou pour un modèle sans allure définie (3 et 7 zones).
 */
export function zonePaces(n: number, refs: Refs | null | undefined): ZonePace[] | null {
  const vc = pos(refs?.VC);
  if (!vc || (n !== 5 && n !== SIX_MODEL_HR_ZONES)) return null;
  const six = n === SIX_MODEL_HR_ZONES;
  const at = (i: number) => vc * VC_EDGES[i];
  const vmax = six ? vo2maxSpeed(refs)?.kmh ?? null : null;
  const rows: ZonePace[] = [
    { tag: "Z1", label: "Endurance fondamentale", hrZone: 1, loKmh: at(0), hiKmh: at(1) },
    { tag: "Z2", label: "Endurance active", hrZone: 2, loKmh: at(1), hiKmh: at(2) },
    { tag: "Z3", label: "Tempo", hrZone: 3, loKmh: at(2), hiKmh: at(3) },
    { tag: six ? "Z4a" : "Z4", label: six ? "Sous le SV2" : "bas", hrZone: 4, loKmh: at(3), hiKmh: at(4) },
    { tag: six ? "Z4b" : "Z4", label: six ? "SV2" : "haut", hrZone: six ? 5 : 4, loKmh: at(4), hiKmh: at(5) },
    { tag: "Z5", label: "VO₂max", hrZone: six ? 6 : 5, loKmh: at(5), hiKmh: vmax },
  ];
  if (six) rows.push({ tag: "Z6", label: "Sprint", hrZone: null, loKmh: vmax, hiKmh: null });
  return rows;
}

/** Une des vitesses de base est estimée : les allures se lisent avec « ≈ ». */
export function paceIsEstimated(row: ZonePace, refs: Refs | null | undefined): boolean {
  if (isVcEstimated(refs)) return true;
  return (row.tag === "Z6" || (row.tag === "Z5" && row.hiKmh !== null)) && !pos(refs?.VMA);
}

const mmss = (kmh: number) => {
  const s = Math.round(3600 / kmh);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** « 4:27–4:47 » (rapide → lente), « 3:53 et plus vite », « — ». */
export function fmtZonePace(row: Pick<ZonePace, "loKmh" | "hiKmh">, estimated = false): string {
  if (!row.loKmh) return "—";
  const p = estimated ? "≈ " : "";
  return row.hiKmh ? `${p}${mmss(row.hiKmh)}–${mmss(row.loKmh)}` : `${p}${mmss(row.loKmh)} et plus vite`;
}

/**
 * Zones FC (1..n) couvertes par la « Zone 1 à 5 » d'une séance. En 6 zones, la
 * Zone 4 couvre Z4a et Z4b, la Zone 5 est Z5. Ailleurs : la zone du même numéro.
 */
export function hrZonesOfTarget(zone: number, n: number): { first: number; last: number } | null {
  if (!Number.isInteger(zone) || zone < 1) return null;
  if (n === SIX_MODEL_HR_ZONES) {
    if (zone > 5) return null;
    return zone < 4 ? { first: zone, last: zone } : zone === 4 ? { first: 4, last: 5 } : { first: 6, last: 6 };
  }
  return zone <= n ? { first: zone, last: zone } : null;
}

// ── Cible « Zone n » d'une séance : FC et allure ─────────────────────────────

const boundKey = (i: number) => `__hrz_${i}`;
const RUN_KEY = "__hrz_run";

/** Ajoute aux références les bornes FC de l'athlète (clés internes) ; `run` : séance de course, l'allure a un sens. */
export function withZoneRefs<T extends Refs>(refs: T | undefined, bounds: readonly number[] | null | undefined, run: boolean): T | undefined {
  if (!refs || !bounds || (bounds.length !== 4 && bounds.length !== 5)) return refs;
  const extra: Record<string, number> = run ? { [RUN_KEY]: 1 } : {};
  bounds.forEach((b, i) => { extra[boundKey(i)] = b; });
  return { ...refs, ...extra };
}

/**
 * « 126–139 bpm · 5:21–6:00 /km » sous une cible « Zone n » : la FC d'abord en
 * basse intensité (Z1 à Z3), l'allure d'abord en Z4 et Z5. `null` si inconnu.
 */
export function zoneTargetHint(zone: number, refs: Refs | null | undefined): string | null {
  if (!refs) return null;
  const bounds: number[] = [];
  for (let i = 0; i < 5; i++) { const b = pos(refs[boundKey(i)]); if (b === null) break; bounds.push(b); }
  const n = bounds.length + 1;
  const hz = bounds.length >= 4 ? hrZonesOfTarget(zone, n) : null;
  if (!hz) return null;
  const lo = hz.first === 1 ? null : bounds[hz.first - 2];
  const hi = hz.last === n ? null : bounds[hz.last - 1] - 1;
  const hr = lo === null ? `jusqu'à ${hi} bpm` : hi === null ? `dès ${lo} bpm` : `${lo}–${hi} bpm`;
  const rows = refs[RUN_KEY] ? (zonePaces(n, refs) ?? []).filter((r) => r.hrZone !== null && r.hrZone >= hz.first && r.hrZone <= hz.last) : [];
  if (!rows.length) return hr;
  const last = rows[rows.length - 1];
  const pace = `${fmtZonePace({ loKmh: rows[0].loKmh, hiKmh: last.hiKmh }, rows.some((r) => paceIsEstimated(r, refs)))} /km`;
  return zone <= 3 ? `${hr} · ${pace}` : `${pace} · ${hr}`;
}
