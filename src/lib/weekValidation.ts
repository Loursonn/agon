import { addDays, localIsoDay, type IsoDay } from "@shared/domain/dates";
import { mondayOf } from "@/lib/trainingLoadWeek";

/**
 * « Bilan de la semaine » validé par le coach (accueil coach) : la semaine
 * concernée est toujours la semaine écoulée (lundi précédent), relue le lundi.
 */
export function reviewedWeek(today: IsoDay = localIsoDay()): IsoDay {
  return addDays(mondayOf(today), -7);
}

export interface WeekValidationRow {
  athleteId: string;
  name: string;
  validatedAt: string | null;
}

/** Un athlète par ligne : « à valider » d'abord, puis par nom. */
export function weekValidationRows(
  athletes: readonly { id: string; name: string }[],
  validations: readonly { athlete_id: string; validated_at: string | null }[],
): WeekValidationRow[] {
  const at = new Map(validations.map((v) => [v.athlete_id, v.validated_at]));
  return athletes
    .map((a) => ({ athleteId: a.id, name: a.name, validatedAt: at.get(a.id) ?? null }))
    .sort((x, y) => Number(x.validatedAt != null) - Number(y.validatedAt != null) || x.name.localeCompare(y.name, "fr"));
}
