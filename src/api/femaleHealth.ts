import type { QueryClient } from "@tanstack/react-query";
import { addDays, isIsoDay, localIsoDay, type IsoDay } from "@shared/domain/dates";
import {
  readCycleDay, readIntakeRow, type AlertAck, type CycleDay, type CycleTag, type FemaleIntake, type Leaks, type Regularity,
} from "@shared/domain/cycle";
import { ApiError, check, db, unwrap, unwrapRows } from "./client";

/**
 * Suivi de la femme (docs/SUIVI_FEMME.md) : `female_tracking` (activé par le
 * coach), `cycle_days` (questions du cycle du wellness), `female_intakes`
 * (bilan d'entrée, la ligne la plus récente fait foi), `female_alert_acks`
 * (« C'est fait » du coach). Écritures par RPC uniquement. Jamais lu par l'IA
 * ni par le staff (RLS).
 */

export const femaleKeys = {
  all: (aid: string) => ["female", aid] as const,
  tracking: (aid: string) => ["female", aid, "tracking"] as const,
  days: (aid: string, since: IsoDay) => ["female", aid, "days", since] as const,
  intake: (aid: string) => ["female", aid, "intake"] as const,
  acks: (aid: string) => ["female", aid, "acks"] as const,
};

export function invalidateFemaleHealth(qc: QueryClient, athleteId: string): Promise<void> {
  return qc.invalidateQueries({ queryKey: femaleKeys.all(athleteId) });
}

/** Historique lu par défaut : 6 mois (alertes de cycle et frise de 90 jours). */
export const defaultCycleSince = (today: IsoDay = localIsoDay()) => addDays(today, -180);

/** Suivi activé pour cette athlète ? Faux sans ligne. Lève si la lecture échoue. */
export async function getFemaleTracking(athleteId: string): Promise<boolean> {
  const row = unwrap(
    await db().from("female_tracking").select("enabled").eq("athlete_id", athleteId).maybeSingle(),
    "Lecture du suivi de la femme impossible",
  );
  return row?.enabled === true;
}

/** Le coach (référent ou co-coach) active ou coupe le suivi. */
export async function setFemaleTracking(athleteId: string, enabled: boolean): Promise<boolean> {
  return unwrap(
    await db().rpc("set_female_tracking", { p_athlete: athleteId, p_enabled: enabled }),
    "Réglage du suivi de la femme impossible",
  ) === true;
}

export async function getCycleDays(athleteId: string, since: IsoDay = defaultCycleSince()): Promise<CycleDay[]> {
  const rows = unwrapRows(
    await db().from("cycle_days").select("day, bleeding, symptoms, tags").eq("athlete_id", athleteId).gte("day", since).order("day"),
    "Lecture du cycle impossible",
  );
  return rows.map(readCycleDay).filter((d): d is CycleDay => d !== null);
}

/** Réponses du cycle d'un jour, telles que l'écran les envoie. */
export interface CycleAnswer {
  bleeding: number | null;
  symptoms: number | null;
  tags: CycleTag[];
}

/** Enregistre les réponses du jour (rejouable : file hors ligne). Tout vide efface. */
export async function saveCycleDay(athleteId: string, day: IsoDay, a: CycleAnswer): Promise<CycleDay | null> {
  if (!isIsoDay(day)) throw new ApiError("Enregistrement du cycle impossible", { message: `jour invalide (${day})` });
  const row = unwrap(
    await db().rpc("cycle_set_day", {
      p_athlete: athleteId, p_day: day, p_bleeding: a.bleeding as number, p_symptoms: a.symptoms as number, p_tags: a.tags,
    }),
    "Enregistrement du cycle impossible",
  );
  return readCycleDay(row);
}

export async function getFemaleIntake(athleteId: string): Promise<FemaleIntake | null> {
  const row = unwrap(
    await db().from("female_intakes").select("*").eq("athlete_id", athleteId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    "Lecture du bilan impossible",
  );
  return readIntakeRow(row);
}

/** Réponses du bilan, telles que l'écran les envoie. */
export interface IntakeAnswers {
  hormonal: boolean;
  regularity: Regularity;
  lastPeriodStart: IsoDay | null;
  usualCycleDays: number | null;
  painfulPeriods: boolean;
  heavyBleeding: boolean;
  intermenstrual: boolean;
  urinaryLeaks: Leaks;
  pelvicHeaviness: boolean;
}

export async function saveFemaleIntake(athleteId: string, a: IntakeAnswers): Promise<FemaleIntake> {
  const row = unwrap(
    await db().rpc("female_intake_save", {
      p_athlete: athleteId,
      p_intake: {
        hormonal: a.hormonal,
        regularity: a.regularity,
        last_period_start: a.lastPeriodStart,
        usual_cycle_days: a.usualCycleDays,
        painful_periods: a.painfulPeriods,
        heavy_bleeding: a.heavyBleeding,
        intermenstrual: a.intermenstrual,
        urinary_leaks: a.urinaryLeaks,
        pelvic_heaviness: a.pelvicHeaviness,
      },
    }),
    "Enregistrement du bilan impossible",
  );
  const intake = readIntakeRow(row);
  if (!intake) throw new ApiError("Enregistrement du bilan impossible", { message: "réponse illisible" });
  return intake;
}

/** « C'est fait » du coach (l'athlète n'y a pas accès). */
export async function getFemaleAlertAcks(athleteId: string): Promise<AlertAck[]> {
  const rows = unwrapRows(
    await db().from("female_alert_acks").select("alert_key, ref, acked_at").eq("athlete_id", athleteId),
    "Lecture des alertes impossible",
  );
  return rows.map((r) => ({ key: r.alert_key, ref: r.ref, ackedAt: r.acked_at }));
}

export async function ackFemaleAlert(athleteId: string, key: string, ref: string): Promise<void> {
  check(
    await db().rpc("female_alert_ack", { p_athlete: athleteId, p_key: key, p_ref: ref }),
    "Enregistrement impossible",
  );
}
