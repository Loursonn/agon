/**
 * Résultat de la montre d'une séance rattachée — logique pure, testée.
 * Sert au récap d'une séance de muscu (ordi et téléphone) : la montre a
 * enregistré la séance, on montre ses chiffres avant le prévu. Une mesure
 * absente s'affiche « — ». L'attribution « Garmin [appareil] » est obligatoire.
 */
import { attributionOf } from "@/lib/activityDetail";
import type { DoneActivity, PlannedVsDoneDay } from "@/lib/plannedVsDone";
import { DASH, fmtClock, fmtInt, fmtKm, fmtPaceOrSpeed, sportFamily } from "@/lib/seance";

export interface WatchFigure {
  label: string;
  value: string;
  unit?: string;
}

export interface WatchResult {
  activityId: string;
  attribution: string;
  figures: WatchFigure[];
  /** Le fichier (courbes) n'est pas encore arrivé : le détail n'a pas de courbes. */
  syncing: boolean;
}

/** Activité de montre rattachée (lien actif, `auto` compris) à une séance prévue du jour. */
export function linkedWatchActivity(
  day: Pick<PlannedVsDoneDay, "planned"> | undefined | null,
  kind: string,
  id: string,
): DoneActivity | null {
  return day?.planned.find((p) => p.kind === kind && p.id === id)?.activity ?? null;
}

export function watchResultOf(a: DoneActivity): WatchResult {
  const bike = sportFamily(a.sport) === "bike";
  const pace = a.distanceM && a.avgPaceSPerKm ? fmtPaceOrSpeed(a.avgPaceSPerKm, bike) : DASH;
  const figures: WatchFigure[] = [
    { label: "Durée", value: fmtClock(a.durationS) },
    ...(a.distanceM ? [{ label: "Distance", value: fmtKm(a.distanceM), unit: "km" }] : []),
    ...(a.distanceM ? [{ label: bike ? "Vitesse moy." : "Allure moy.", value: pace, unit: pace !== DASH ? (bike ? "km/h" : "/km") : undefined }] : []),
    { label: "FC moy.", value: fmtInt(a.avgHr), unit: a.avgHr != null ? "bpm" : undefined },
  ];
  return {
    activityId: a.id,
    attribution: attributionOf(a.source, a.deviceName),
    figures,
    syncing: a.hasStream === false,
  };
}
