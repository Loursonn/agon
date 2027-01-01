/**
 * Agenda extérieur vu par Agon. Tout ce qui est propre à Google vit dans
 * `google.ts` ; la synchro (`sync.ts`) ne connaît que cette forme.
 */

export interface CalendarEvent {
  id: string;
  etag: string | null;
  cancelled: boolean;
  title: string;
  /** Instants ISO ; `null` pour une journée entière. */
  from: string | null;
  to: string | null;
  /** Journée entière : jours « AAAA-MM-JJ », fin exclue. */
  days: { from: string; to: string } | null;
  /** L'événement bloque-t-il l'heure ? (ni transparent, ni refusé, ni anniversaire) */
  busy: boolean;
  /** Série dont cette date fait partie, et son heure d'origine. */
  masterId: string | null;
  originalFrom: string | null;
  videoUrl: string | null;
  /** Règles de répétition, sur la série elle-même seulement. */
  recurrence: string[];
}

export interface EventWrite {
  title?: string;
  from?: string;
  to?: string;
  timezone?: string;
  /** `false` : l'événement reste visible mais la plage est libre. */
  busy?: boolean;
  tone?: "attente" | "confirme" | "libre";
  location?: string | null;
  /** Crée un lien de visio ; la clé rend la demande rejouable. */
  createVideo?: string;
  removeVideo?: boolean;
}

export interface OwnedCalendar { id: string; name: string; primary: boolean }

export interface CalendarPort {
  calendars(): Promise<OwnedCalendar[]>;
  /** Dates une par une, supprimées comprises. */
  list(calendarId: string, from: string, to: string): Promise<CalendarEvent[]>;
  get(calendarId: string, eventId: string): Promise<CalendarEvent | null>;
  insert(calendarId: string, eventId: string, w: EventWrite): Promise<CalendarEvent>;
  patch(calendarId: string, eventId: string, w: EventWrite, etag?: string | null): Promise<CalendarEvent>;
  remove(calendarId: string, eventId: string): Promise<void>;
}

/**
 * auth     : accès retiré ou expiré, le coach doit se reconnecter
 * retry    : panne ou trop d'appels, réessayer plus tard
 * gone     : l'événement n'existe plus
 * conflict : il a changé entre la lecture et l'écriture, ou existe déjà
 * bad      : demande refusée
 */
export type CalendarErrorKind = "auth" | "retry" | "gone" | "conflict" | "bad";

export class CalendarError extends Error {
  constructor(readonly kind: CalendarErrorKind, message: string) {
    super(message);
  }
}
