/**
 * Lien à la main, par le coach, entre une séance prévue et une activité de
 * montre (Garmin, COROS, fichier) — logique pure, testée.
 *
 * Le lien lui-même est celui du rapprochement automatique
 * (`activity_plan_links`, RPC `link_activity_to_plan` / `decide_plan_link`) :
 * un seul mécanisme, un pour un (une activité valide une seule séance).
 *
 * Règles (décisions Hugo, 2026-12-07) :
 * - depuis la séance, le coach choisit parmi les activités de la SEMAINE de la
 *   séance (lundi → dimanche) ;
 * - activités proposées : libres, ou seulement « proposées » par Agon pour une
 *   autre séance (lien `auto`, que le lien manuel remplace) ; une activité
 *   confirmée ailleurs n'est pas proposée (la délier d'abord) ;
 * - délier = « Ce n'est pas cette séance » : l'activité redevient libre et ce
 *   couple n'est plus jamais reproposé automatiquement.
 *
 * Retours : la page rapproche aussi les courses côté navigateur (`watch_run`,
 * `useRunningVolume`). Le lien en base l'emporte : il remplace ce
 * rapprochement, et un couple refusé ou une activité liée ailleurs l'annule.
 */
import { addDays, type IsoDay } from "@shared/domain/dates";
import type { DoneActivity, PlannedItem, PlannedKind, PlannedVsDoneDay } from "@/lib/plannedVsDone";
import type { RunMatch } from "@/lib/watchRunMatching";

/** Lundi et dimanche de la semaine d'un jour "YYYY-MM-DD". */
export function weekOf(day: IsoDay): { from: IsoDay; to: IsoDay } {
  const [y, m, d] = day.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = dimanche
  const from = addDays(day, -((dow + 6) % 7));
  return { from, to: addDays(from, 6) };
}

export function findPlanned(
  days: readonly PlannedVsDoneDay[] | undefined,
  kind: PlannedKind,
  id: string,
): PlannedItem | null {
  for (const d of days ?? []) for (const p of d.planned) if (p.kind === kind && p.id === id) return p;
  return null;
}

export interface LinkCandidate {
  activity: DoneActivity;
  /** Séance à laquelle Agon l'a proposée (lien `auto`), sinon `null`. */
  proposedFor: { kind: PlannedKind; id: string; label: string } | null;
}

const dayGap = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`));

/**
 * Activités de la plage chargée qu'on peut lier à la séance `kind`/`id` :
 * libres, ou proposées (auto) pour une autre séance. Le jour de la séance
 * d'abord, puis les plus proches ; à jour égal, par heure de départ.
 */
export function linkCandidates(
  days: readonly PlannedVsDoneDay[] | undefined,
  kind: PlannedKind,
  id: string,
): LinkCandidate[] {
  const target = findPlanned(days, kind, id);
  const out: LinkCandidate[] = [];
  for (const d of days ?? []) {
    for (const a of d.free) out.push({ activity: a, proposedFor: null });
    for (const p of d.planned) {
      if (!p.activity || p.linkStatus !== "auto" || (p.kind === kind && p.id === id)) continue;
      out.push({ activity: p.activity, proposedFor: { kind: p.kind, id: p.id, label: p.label } });
    }
  }
  const ref = target?.date ?? null;
  return out.sort((x, y) =>
    (ref ? dayGap(x.activity.date, ref) - dayGap(y.activity.date, ref) : 0) ||
    x.activity.startedAt.localeCompare(y.activity.startedAt),
  );
}

/** Rattachement en base vu comme une « sortie de montre » des Retours (étiquette, clic, statut). */
export function runMatchOfPlanned(p: PlannedItem): RunMatch | null {
  const a = p.activity;
  if (!a) return null;
  return {
    plannedId: p.id,
    plannedLabel: p.label,
    activityId: a.id,
    activitySource: a.source,
    activityDevice: a.deviceName,
    date: a.date,
    watchKm: a.distanceM ? a.distanceM / 1000 : null,
    watchDurationS: a.durationS ?? null,
    countedKm: null,
    countedSource: null,
  };
}

export interface PlanLinkIndex {
  /** `kind:id` → séance prévue avec activité rattachée en base. */
  linked: Map<string, PlannedItem>;
  /** Activités rattachées en base (auto ou confirmé). */
  linkedActivities: Set<string>;
  /** `kind:id` → activités refusées pour cette séance. */
  rejected: Map<string, Set<string>>;
}

export function planLinkIndex(days: readonly PlannedVsDoneDay[] | undefined): PlanLinkIndex {
  const linked = new Map<string, PlannedItem>();
  const linkedActivities = new Set<string>();
  const rejected = new Map<string, Set<string>>();
  for (const d of days ?? []) {
    for (const p of d.planned) {
      const k = `${p.kind}:${p.id}`;
      if (p.activity) {
        linked.set(k, p);
        linkedActivities.add(p.activity.id);
      }
      if (p.rejectedActivityIds?.length) rejected.set(k, new Set(p.rejectedActivityIds));
    }
  }
  return { linked, linkedActivities, rejected };
}

/**
 * Sortie de montre à afficher sur une séance des Retours : le lien en base
 * d'abord ; sinon le rapprochement course du navigateur, sauf si la base l'a
 * refusé pour cette séance ou a rattaché cette activité à une autre séance.
 */
export function retoursWatchRun(
  kind: PlannedKind,
  plannedId: string,
  clientMatch: RunMatch | null | undefined,
  index: PlanLinkIndex | null,
): RunMatch | null {
  if (!index) return clientMatch ?? null;
  const k = `${kind}:${plannedId}`;
  const p = index.linked.get(k);
  if (p) return runMatchOfPlanned(p);
  if (!clientMatch) return null;
  if (index.linkedActivities.has(clientMatch.activityId)) return null;
  if (index.rejected.get(k)?.has(clientMatch.activityId)) return null;
  return clientMatch;
}
