/**
 * Dates et heures d'un rendez-vous, en toutes lettres. Partagé par l'app et par
 * les notifications (Edge Function `notifications-dispatch`).
 *
 * `timeZone` absent = fuseau de l'appareil (app). Le serveur le donne toujours.
 */

function parts(iso: string, timeZone: string | undefined, weekday: "long" | "short", month: "long" | "short"): Record<string, string> {
  const fmt = new Intl.DateTimeFormat("fr-FR", {
    weekday, day: "numeric", month, hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone,
  });
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(new Date(iso))) out[p.type] = p.value;
  return out;
}

const hourOf = (p: Record<string, string>): string => {
  const h = String(Number(p.hour));
  // Espaces insécables : « 11 h 15 » ne se coupe pas en fin de ligne.
  return p.minute === "00" ? `${h}\u00a0h` : `${h}\u00a0h\u00a0${p.minute}`;
};

/** « 10 h », « 10 h 30 ». */
export function appointmentHour(iso: string, timeZone?: string): string {
  return hourOf(parts(iso, timeZone, "short", "short"));
}

/** « samedi 9 janvier à 10 h ». */
export function appointmentWhen(iso: string, timeZone?: string): string {
  const p = parts(iso, timeZone, "long", "long");
  return `${p.weekday} ${p.day === "1" ? "1er" : p.day} ${p.month} à ${hourOf(p)}`;
}

/** « sam. 9 janv., 10 h ». */
export function appointmentWhenShort(iso: string, timeZone?: string): string {
  const p = parts(iso, timeZone, "short", "short");
  return `${p.weekday} ${p.day === "1" ? "1er" : p.day} ${p.month}, ${hourOf(p)}`;
}
