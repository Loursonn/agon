/**
 * Alertes wellness du coach : les athlètes dont la dernière saisie s'écarte de
 * leur propre habitude (cf. `src/lib/wellnessBaseline.ts`).
 *
 * Remplace l'ancien `useOverloadedAthletes`, qui testait `fatigue > 7` sur une
 * échelle de 1 à 5 (condition morte) et `sommeil < 5` (vrai presque tous les
 * jours). Ici, le seuil est propre à chaque athlète.
 */
import { useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { localISO } from "@/lib/date";
import type { IsoDay } from "@shared/domain/dates";
import { assessWellness, daysBetween, formatAssessment, type WellnessAssessment } from "@/lib/wellnessBaseline";
import type { WellnessHistory } from "@shared/domain/wellness";
import type { Light } from "@shared/domain/wellnessLight";
import type { SavedLight } from "@/api/wellnessLight";
import { useWellnessHistories } from "./useWellness";
import { useSavedWellnessLights } from "./useWellnessLight";

export interface WellnessAlert {
  athleteId: string;
  athleteName: string;
  /** `alerte` = feu rouge (ou alerte d'écart sans feu), `vigilance` = feu orange (ou vigilance). */
  level: "alerte" | "vigilance";
  /** Feu du matin enregistré ; null = pas de feu ce matin, l'alerte vient de l'écart à l'habitude. */
  light: Light | null;
  /** Phrase affichée : celle du feu, sinon l'écart à l'habitude. */
  text: string;
  assessment: WellnessAssessment;
}

/**
 * Le feu du matin est le verdict unique (décision Hugo, 29/11) : un feu vert ne
 * lève aucune alerte, même si une note s'écarte de l'habitude ; orange / rouge
 * lèvent l'alerte avec la phrase du feu. Sans feu enregistré ce matin (athlète
 * pas encore passé par l'app), on garde l'alerte d'écart à l'habitude.
 */
export function alertFrom(assessment: WellnessAssessment, saved: SavedLight | undefined): Pick<WellnessAlert, "level" | "light" | "text"> | null {
  if (saved) {
    if (saved.light === "green") return null;
    return { level: saved.light === "red" ? "alerte" : "vigilance", light: saved.light, text: saved.sentence };
  }
  if (assessment.level === "none") return null;
  return {
    level: assessment.level,
    light: null,
    text: formatAssessment(assessment) + (assessment.twoConsecutive ? " · 2 saisies de suite" : ""),
  };
}

/** Réponse « blessé/malade » de la dernière saisie (aujourd'hui ou hier). */
export interface WellnessInjuryAlert {
  athleteId: string;
  athleteName: string;
  /** Jour ISO de la saisie. */
  day: string;
  note: string;
}

/** Rouge avant orange, puis l'écart le plus marqué en premier. */
function severity(a: WellnessAlert): number {
  const rank = a.level === "alerte" ? 0 : 1;
  const worst = a.light ? -100 : a.assessment.deviations[0]?.z ?? 0;
  return rank * 1000 + worst;
}

/** Dernière saisie récente (aujourd'hui ou hier) avec un commentaire « blessé/malade ». */
export function recentInjuryNote(h: WellnessHistory, today: string): { day: string; note: string } | null {
  const days = Object.keys(h).sort();
  const last = days[days.length - 1];
  if (!last) return null;
  const age = daysBetween(last, today);
  const note = h[last].injuryNote;
  return note && age >= 0 && age <= 1 ? { day: last, note } : null;
}

/**
 * Athlètes en vigilance ou en alerte, les plus critiques d'abord, et athlètes
 * qui se déclarent blessés/malades dans leur dernière saisie (`injuries`).
 * Une seule requête pour tous les athlètes (`asp:wh` + archive), lue par le
 * domaine wellness : les clés compactes réelles sont enfin vues.
 */
export function useWellnessAlerts() {
  const { athletes } = useAuth();
  const today = localISO(new Date());
  const athleteIds = useMemo(() => athletes.map((a) => a.id), [athletes]);
  const query = useWellnessHistories(athleteIds);
  const lights = useSavedWellnessLights(athleteIds, today as IsoDay);

  const { alerts, injuries } = useMemo(() => {
    const alerts: WellnessAlert[] = [];
    const injuries: WellnessInjuryAlert[] = [];
    for (const a of athletes) {
      const h = query.data?.[a.id];
      if (!h) continue;
      const athleteName = a.full_name ?? "Athlète";
      const assessment = assessWellness(h, today);
      // Feux pas encore lus : on attend plutôt que d'afficher une alerte que le feu contredirait.
      const alert = lights.isLoading ? null : alertFrom(assessment, lights.data?.[a.id]);
      if (alert) alerts.push({ athleteId: a.id, athleteName, assessment, ...alert });
      const inj = recentInjuryNote(h, today);
      if (inj) injuries.push({ athleteId: a.id, athleteName, ...inj });
    }
    alerts.sort((x, y) => severity(x) - severity(y));
    return { alerts, injuries };
  }, [query.data, lights.data, lights.isLoading, athletes, today]);

  return { alerts, injuries, isLoading: query.isLoading || lights.isLoading };
}
