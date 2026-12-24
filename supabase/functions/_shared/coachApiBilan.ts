/**
 * `GET /athletes/:id/bilan` : le bilan de l'app (`domain/bilan.ts`), réduit à ce
 * qu'une IA a le droit de lire.
 *
 * Ce qui ne sort jamais, même déduit :
 *  - la montre : aucune sortie n'est donnée au calcul, les nuits et les efforts
 *    de test qui en viennent sont retirés AVANT lui (`withoutWatch`), et
 *    « manquée » et « à confirmer » sont une seule ligne, `sans_reponse` ;
 *  - la nutrition : l'accord IA ne la cite pas ;
 *  - le texte libre de l'athlète, dont le nom des habitudes qu'il s'est données.
 *
 * Douleur, maladie, envie et weekly reviews : bloc `sante`, seulement avec
 * l'accord du 15/11/2026 (comme `details_sante` de `/summary`).
 * Raisons des annulations : `raisons_annulation`, seulement avec l'accord du
 * 23/12/2026 (`AI_CANCEL_REASONS_SINCE`) ; sans lui, le champ est absent.
 *
 * Module pur, testé par vitest.
 */
import {
  type Bilan, type BilanInput, type BilanSessions, type BilanVolume, type BilanWellness, GAP_LABEL, type Gap, type GapKey,
  type PlannedReal, type Rate, takeaways, WELLNESS_METRICS, type WellnessMetric,
} from "./domain/bilan.ts";
import type { Attendance } from "./domain/sessionState.ts";
import { sleepIsDeclared, type WatchEfforts } from "./watchOrigin.ts";

/** Retire du calcul ce qui vient d'une montre. À appeler avant `computeBilan`. */
export function withoutWatch(input: BilanInput, w: { hadWatch: boolean; efforts: Pick<WatchEfforts, "resultIds"> }): BilanInput {
  const { watch: _never, ...rest } = input;
  void _never;
  return {
    ...rest,
    nutrition: null,
    wellness: input.wellness.map((e) =>
      sleepIsDeclared(e.sleep, w.hadWatch) ? e : { ...e, sleep: { ...e.sleep, bedtime: null, wake: null, hours: null } }),
    testResults: input.testResults.filter((r) => !w.efforts.resultIds.has(r.id)),
  };
}

const rateOut = (n: string, of: string, r: Rate) => ({ [n]: r.n, [of]: r.of, pourcentage: r.pct });

function assiduiteOut(a: Attendance) {
  return {
    faites: a.done,
    dues: a.due,
    pourcentage: a.pct,
    dont_faites_en_partie: a.partial,
    sans_reponse: a.missed + a.toConfirm,
    annulees: a.cancelled,
    en_plus: a.extra,
    repoussees_apres: a.postponed,
  };
}

/** Ce que l'accord IA de l'athlète couvre, au-delà du texte du 30/10/2026. */
export interface BilanConsent {
  health: boolean;
  reasons: boolean;
}

function sessionsOut(s: BilanSessions, opts: BilanConsent) {
  return {
    ...assiduiteOut(s.attendance),
    // Toutes les annulations de l'athlète, excusées (non dues) comprises : le total peut dépasser `annulees`.
    ...(opts.reasons ? { raisons_annulation: s.reasons.map((r) => ({ raison: r.reason, nombre: r.n })) } : {}),
    deplacees: { nombre: s.moved.n, dont_faites: s.moved.done },
    criteres: { atteints: s.criteria.n, reponses: s.criteria.of, pourcentage: s.criteria.pct, seances_avec_critere: s.criteria.sessions },
    tests: { faits: s.attendance.tests.done, prevus: s.attendance.tests.due },
    competitions: { remplies: s.attendance.competitions.done, prevues: s.attendance.competitions.due },
  };
}

function plannedRealOut(p: PlannedReal) {
  return {
    prevu: p.planned,
    reel: p.real,
    seances_mesurees: p.measured.n,
    seances_faites: p.measured.of,
    seances_sans_prevu: p.plannedMissing,
    dont_origine_inconnue: p.unknownOrigin,
    prevu_non_confirme: { total: p.unconfirmed.total, seances: p.unconfirmed.n },
    comparaison: p.compared ? { prevu: p.compared.planned, reel: p.compared.real, seances: p.compared.n } : null,
  };
}

function volumeOut(v: BilanVolume) {
  return {
    duree_endurance_min: plannedRealOut(v.enduranceMin),
    duree_muscu_min: { reel: v.strengthMin.real, seances_mesurees: v.strengthMin.measured.n, seances_faites: v.strengthMin.measured.of },
    course_km: { ...plannedRealOut(v.runKm), dont_prevu_estime: v.runKm.plannedEstimated },
    series: {
      prevues: v.sets.planned,
      faites: v.sets.done,
      ajoutees: v.sets.added,
      comparaison: v.sets.compared
        ? { prevues: v.sets.compared.planned, faites: v.sets.compared.done, pourcentage: v.sets.compared.pct, seances: v.sets.compared.n }
        : null,
    },
    charge: v.load ? { visee_kg: v.load.targetKg, reelle_kg: v.load.realKg, ecart_pourcent: v.load.deltaPct, series: v.load.sets } : null,
    series_sans_charge_visee: v.loadNoTarget,
    tonnage_kg: v.tonnageKg,
    rir: v.rir ? { vise: v.rir.target, reel: v.rir.real, ecart: v.rir.delta, series: v.rir.sets } : null,
    rpe: {
      moyen: v.rpe.avg, seances_notees: v.rpe.rated.n, seances_faites: v.rpe.rated.of,
      comparaison: v.rpe.compared ? { vise: v.rpe.compared.target, reel: v.rpe.compared.real, seances: v.rpe.compared.n } : null,
    },
    charge_interne: { points: v.internalLoad.points, seances_mesurees: v.internalLoad.measured.n, seances_faites: v.internalLoad.measured.of },
  };
}

const METRIC_KEY: Record<WellnessMetric, string> = {
  score: "score", fatigue: "fatigue", sommeil: "sommeil", stress: "stress", energie: "energie", doms: "fraicheur_musculaire",
  envie: "envie", sleepH: "sommeil_h",
};
/** `envie` est couverte par l'accord santé : dans `sante`, pas ici. */
const OPEN_METRICS = WELLNESS_METRICS.filter((m) => m !== "envie");

function wellnessOut(w: BilanWellness) {
  return {
    ...rateOut("jours_remplis", "jours_attendus", w.days),
    moyennes: Object.fromEntries(OPEN_METRICS.map((m) => [METRIC_KEY[m], w.avg[m]])),
  };
}

function healthOut(w: BilanWellness, r: Bilan["reviews"]) {
  return {
    envie: w.avg.envie,
    douleur: { max: w.pain.max, jours_a_4_ou_plus: w.pain.days, jours_renseignes: w.pain.answered },
    jours_malade: w.sickDays,
    weekly_reviews: r
      ? {
        envoyees: r.sent.n, attendues: r.sent.of,
        retours_du_coach: r.replies.n,
        engagements: { tenus: r.commitments.n, dont_en_partie: r.commitments.partly, evalues: r.commitments.of, pourcentage: r.commitments.pct },
      }
      : null,
  };
}

/** Manques nommés, avec leur compte. `weekly_review` dépend de l'accord santé. */
export function gapsOut(gaps: readonly Gap[], opts: { health: boolean }) {
  const hidden = new Set<GapKey>(opts.health ? [] : ["weekly_review"]);
  return gaps.filter((g) => !hidden.has(g.key)).map((g) => ({ donnee: g.key, nombre: g.missing, sur: g.of, explication: GAP_LABEL[g.key] }));
}

const text = (v: string, max = 80) => v.replace(/[\r\n`$]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function buildBilanOut(b: Bilan, athlete: { id: string; prenom: string }, opts: BilanConsent) {
  const keep = takeaways(b, opts);
  let own = 0;
  return {
    athlete,
    version: b.version,
    periode: {
      du: b.period.from, au: b.period.to, terminee: b.complete, calcule_le: b.asOf, debut_du_coaching: b.coachingStart,
    },
    echelles: {
      notes: "1 à 5, 5 = mieux", score: "0 à 100", rpe: "1 à 10", rir: "répétitions en réserve",
      charge_interne: "RPE × minutes", ...(opts.health ? { douleur: "0 à 10" } : {}),
    },
    seances: sessionsOut(b.sessions, opts),
    prevu_realise: volumeOut(b.volume),
    par_type: b.byType.map((t) => ({ type: t.type, seances: assiduiteOut(t.attendance), prevu_realise: volumeOut(t.volume) })),
    par_semaine: b.weeks.map((w) => ({
      semaine: `S${w.week.n}`, du: w.week.from, au: w.week.to, complete: w.week.full,
      seances: sessionsOut(w.sessions, opts),
      prevu_realise: volumeOut(w.volume),
      bien_etre: wellnessOut(w.wellness),
      ...(opts.health ? { sante: healthOut(w.wellness, w.reviews) } : {}),
    })),
    bien_etre: {
      ...wellnessOut(b.wellness),
      sommeil_cible_h: b.wellness.sleepTargetH,
      evolution: Object.fromEntries(OPEN_METRICS.map((m) => {
        const c = b.wellness.change[m];
        return [METRIC_KEY[m], c ? { premiere_semaine: c.first, derniere_semaine: c.last, ecart: c.delta } : null];
      })),
    },
    ...(opts.health ? { sante: healthOut(b.wellness, b.reviews) } : {}),
    habitudes: b.habits
      ? {
        ...rateOut("jours_coches", "jours_attendus", b.habits.total),
        liste: b.habits.list.map((h) => ({
          id: h.id,
          nom: h.byCoach ? text(h.name, 40) : `habitude de l'athlète n°${++own}`,
          ...rateOut("jours_coches", "jours_attendus", h.days),
        })),
      }
      : null,
    progres: {
      records: b.progress.records.map((r) => ({ exercice: text(r.exercise), kg: r.kg, precedent_kg: r.previous, gain_kg: r.gain, date: r.date })),
      exercices: b.progress.exercises.map((e) => ({
        exercice: text(e.name), rm_estime_par_semaine_kg: e.weeks, premier_kg: e.first, dernier_kg: e.last, evolution_pourcent: e.deltaPct,
      })),
      tests: b.progress.tests.map((t) => ({
        test: text(t.test), mesure: text(t.label, 40), unite: t.unit, date: t.date, valeur: t.value,
        precedente: t.previous, date_precedente: t.previousDate, mieux: t.better,
      })),
      course_km_par_semaine: b.progress.runKm.weeks,
      course_km_total: b.progress.runKm.total,
    },
    a_retenir: { points_forts: keep.strengths.map((t) => t.text), leviers: keep.levers.map((t) => t.text) },
    donnees_manquantes: gapsOut(b.missing, opts),
  };
}
