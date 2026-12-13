/**
 * Familles de sport — pur, sans dépendance : front (`@shared/domain/sportFamily`)
 * et Edge Functions.
 *
 * Une activité arrive avec un sport de montre ou de fichier (`running`,
 * `road_biking`, `LAP_SWIMMING`, `indoor_rowing`…), une séance énergie validée
 * avec le sport saisi (`course`, `velo`, `natation`, `rameur`, `autre`). On les
 * range en familles larges, comprises par un athlète, pour le bilan de la
 * semaine (« 3 h 20 course · 1 h vélo · 40 min rameur »).
 *
 * Sports PORTÉS (Hugo, 13/12/2026) : sans impact au sol (vélo, natation,
 * rameur, ski, SkiErg, elliptique), que l'athlète peut regrouper en un seul
 * total « Sports portés » ou voir sport par sport. La rando reste à part
 * (impact au sol, décision d'Hugo du 13/12).
 */

// ── Course à pied ─────────────────────────────────────────────────────────────

/*
  Comparaison sur une forme réduite (sans casse ni séparateur) : les slugs des
  décodeurs (`trail_running`) et les types Garmin (`TRAIL_RUNNING`) donnent la
  même clé. Exclus volontairement : marche, randonnée (allure et effort
  différents) et `wheelchair_push_run`. Un sport inconnu (`null`) n'est pas de
  la course.
*/
const RUNNING_KEYS = new Set([
  "running",
  "run",
  "trailrunning",
  "trailrun",
  "treadmillrunning",
  "treadmill",
  "indoorrunning",
  "trackrunning",
  "streetrunning",
  "virtualrun",
  "virtualrunning",
  "ultrarun",
  "ultrarunning",
  "obstaclerun",
]);

const sportKey = (sport: string) => sport.toLowerCase().replace(/[^a-z0-9]/g, "");

export function isRunningSport(sport: string | null | undefined): boolean {
  if (!sport) return false;
  return RUNNING_KEYS.has(sportKey(sport));
}

const BIKE = /cycl|bik|ride|velo|vélo|gravel|vtt|spinning/i;

/** Vélo sous toutes ses formes (route, home trainer, VTT, gravel, e-bike). */
export function isBikeSport(sport: string | null | undefined): boolean {
  return !!sport && BIKE.test(sport);
}

// ── Familles ──────────────────────────────────────────────────────────────────

export const SPORT_FAMILIES = [
  "course", "velo", "natation", "rameur", "skierg", "ski", "elliptique", "rando",
  "muscu", "specifique", "autre",
] as const;
export type SportFamily = (typeof SPORT_FAMILIES)[number];

export const SPORT_FAMILY_LABEL: Record<SportFamily, string> = {
  course: "Course",
  velo: "Vélo",
  natation: "Natation",
  rameur: "Rameur",
  skierg: "SkiErg",
  ski: "Ski",
  elliptique: "Elliptique",
  rando: "Rando",
  muscu: "Muscu",
  specifique: "Spécifique",
  autre: "Autre",
};

/** Sports portés : regroupables en un seul total. */
export const CARRIED_FAMILIES: ReadonlySet<SportFamily> = new Set<SportFamily>([
  "velo", "natation", "rameur", "skierg", "ski", "elliptique",
]);

export const isCarriedFamily = (f: SportFamily): boolean => CARRIED_FAMILIES.has(f);

/** Famille d'un sport de montre, de fichier ou d'Agon. Absent ou inconnu → « autre ». */
export function sportFamilyOf(sport: string | null | undefined): SportFamily {
  if (!sport) return "autre";
  const k = sport.toLowerCase();
  const key = sportKey(sport);
  if (k === "course" || isRunningSport(sport)) return "course";
  if (key.includes("skierg")) return "skierg";
  if (isBikeSport(k)) return "velo";
  if (/swim|natation|nage/.test(k)) return "natation";
  if (/row|rameur|aviron/.test(k)) return "rameur";
  if (/ski|snowboard|skating|patin|raquette|snowshoe/.test(k)) return "ski";
  if (/ellipti|stair|escalier/.test(k)) return "elliptique";
  if (/walk|hik|marche|rando|mountaineer|alpinis/.test(k)) return "rando";
  if (/strength|weight|muscu|renfo/.test(k)) return "muscu";
  if (/hyrox|crossfit|hiit|specifique|spécifique|functional/.test(k)) return "specifique";
  return "autre";
}

// ── Volume par famille ────────────────────────────────────────────────────────

export interface FamilyVolume {
  /** Famille, ou `porte` pour le total des sports portés regroupés. */
  family: SportFamily | "porte";
  minutes: number;
  /** Distance, seulement quand elle a un sens pour la famille (pas pour la muscu). */
  km: number | null;
}

export const CARRIED_LABEL = "Sports portés";

/** Familles sans distance utile : une distance de montre y serait trompeuse. */
const NO_DISTANCE: ReadonlySet<SportFamily> = new Set<SportFamily>(["muscu", "specifique", "elliptique", "autre"]);

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Additionne secondes et mètres par famille ; tri du plus long au plus court. */
export function volumeByFamily(items: ReadonlyArray<{ family: SportFamily; seconds: number | null; meters: number | null }>): FamilyVolume[] {
  const acc = new Map<SportFamily, { s: number; m: number; hasM: boolean }>();
  for (const it of items) {
    const s = it.seconds != null && it.seconds > 0 ? it.seconds : 0;
    const m = it.meters != null && it.meters > 0 && !NO_DISTANCE.has(it.family) ? it.meters : 0;
    if (s === 0 && m === 0) continue;
    const a = acc.get(it.family) ?? { s: 0, m: 0, hasM: false };
    a.s += s;
    a.m += m;
    a.hasM ||= m > 0;
    acc.set(it.family, a);
  }
  return [...acc.entries()]
    .map(([family, a]) => ({ family, minutes: Math.round(a.s / 60), km: a.hasM ? round1(a.m / 1000) : null }))
    .filter((v) => v.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
}

/**
 * Vue « Sports portés » en un seul total : les familles portées fondues en une
 * ligne `porte` (durée seule : additionner des km de vélo et de natation n'a
 * pas de sens). Les autres familles restent telles quelles.
 */
export function groupCarried(volumes: readonly FamilyVolume[]): FamilyVolume[] {
  const carried = volumes.filter((v) => v.family !== "porte" && isCarriedFamily(v.family));
  if (carried.length === 0) return [...volumes];
  const rest = volumes.filter((v) => !carried.includes(v));
  const total = { family: "porte" as const, minutes: carried.reduce((a, v) => a + v.minutes, 0), km: null };
  return [...rest, total].sort((a, b) => b.minutes - a.minutes);
}

export function familyLabel(f: FamilyVolume["family"]): string {
  return f === "porte" ? CARRIED_LABEL : SPORT_FAMILY_LABEL[f];
}
