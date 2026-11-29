export type BlockType = 'macrocycle' | 'mesocycle' | 'cycle' | 'microcycle';
export type CompetitionType = 'competition' | 'match' | 'stage' | 'off' | 'autre';
export type CompetitionPriority = 'A' | 'B' | 'C';

/** Libellé du niveau d'une compétition : « Importance A », « Importance B »… */
export function priorityLabel(priority: string | null | undefined): string {
  return priority ? `Importance ${priority}` : '';
}

export interface Competition {
  id: string;
  coach_id: string;
  athlete_id: string;
  macrocycle_id?: string | null;
  name: string;
  type: CompetitionType;
  date: string;
  location: string | null;
  notes: string | null;
  priority: CompetitionPriority;
  /** Dernier jour d'une compétition sur plusieurs jours (null = un jour). */
  date_end?: string | null;
  athlete_comment?: string | null;
  /** Annulée le (null = maintenue) : posé par le serveur. */
  cancelled_at?: string | null;
  /** Qui a annulé (coach, co-coach ou athlète) : posé par le serveur. */
  cancelled_by?: string | null;
  /** Séance du jour J : résultat libre (« 3-1 », « 12e / 80 »), lien, RPE 1-10. */
  result_text?: string | null;
  result_url?: string | null;
  rpe_score?: number | null;
  created_at: string;
}

export type CompetitionInsert = Omit<Competition, 'id' | 'created_at' | 'athlete_comment' | 'cancelled_at' | 'cancelled_by' | 'result_text' | 'result_url' | 'rpe_score'>;

/** Libellé du jour dans le planning (« Jour de compétition », « Jour de match »…) */
export function competitionDayLabel(type: string | null | undefined): string {
  if (type === 'match') return 'Jour de match';
  if (type === 'stage') return 'Stage';
  if (type === 'off') return 'Récup / Off';
  if (type === 'autre') return 'Événement';
  return 'Jour de compétition';
}

export const COMPETITION_META: Record<CompetitionType, { emoji: string; label: string; color: string }> = {
  competition: { emoji: 'CP', label: 'Compétition', color: '#F5A623' },
  match:       { emoji: 'MT', label: 'Match',        color: '#FF5A33' },
  stage:       { emoji: 'ST', label: 'Stage',        color: '#FFC933' },
  off:         { emoji: 'OF', label: 'Récup / Off',  color: '#66F03C' },
  autre:       { emoji: 'AU', label: 'Autre',         color: '#9194A0' },
};

export const BLOCK_COLORS = [
  '#FFC933', '#5AC8FA', '#66F03C', '#F5A623',
  '#FF5A33', '#FF6B9D', '#A78BFA', '#34D399',
];

// ── Life events ──────────────────────────────────────────────────────────────

/**
 * Un événement n'est jamais une séance : il n'entre ni dans la charge, ni dans
 * les stats, ni dans l'adhérence. « soin » : kiné, ostéo, médecin.
 */
export type LifeEventKind = 'stage' | 'voyage' | 'examen' | 'soin' | 'rdv' | 'autre';

export const LIFE_EVENT_LABEL: Record<LifeEventKind, string> = {
  stage: 'Stage',
  voyage: 'Voyage',
  examen: 'Examen',
  soin: 'Soin',
  rdv: 'Rendez-vous',
  autre: 'Autre',
};

/** Par défaut, un soin ou un rendez-vous ne rend pas indisponible pour s'entraîner. */
export function lifeEventUnavailableByDefault(kind: LifeEventKind): boolean {
  return kind !== 'soin' && kind !== 'rdv';
}

export interface LifeEvent {
  id: string;
  athlete_id: string;
  date_start: string;
  date_end: string;
  title: string;
  /** Absent sur les lignes d'avant 2026-11-13 lues par d'anciens écrans : « autre ». */
  kind?: LifeEventKind;
  location?: string | null;
  /** L'athlète ne peut pas s'entraîner ces jours-là (vrai par défaut). */
  unavailable?: boolean;
  created_at: string;
}

export type LifeEventInsert = Omit<LifeEvent, 'id' | 'created_at'>;

/** Default durations (in weeks) for each period level */
export const PERIOD_DEFAULTS: Record<BlockType, number> = {
  macrocycle: 52,  // 12 months
  mesocycle:  13,  // 3 months
  cycle:       4,  // 4 weeks
  microcycle:  1,  // 1 week
};
