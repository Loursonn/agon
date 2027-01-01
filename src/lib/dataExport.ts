import { PROVIDER_RAW_BUCKET, readOwnRows, signOwnRawFiles } from "@/api/account";
import { getProfile } from "@/api/profile";
import { tableMissing } from "@/api/wellness";
import { providerAttribution } from "@/lib/activityDisplay";

/**
 * Export des données personnelles (RGPD art. 15 et 20).
 *
 * Choix d'implémentation : l'export est fait depuis le client, avec le jeton
 * de session de l'utilisateur, et non par une Edge Function à clé
 * service_role. Conséquence directe : les politiques RLS s'appliquent, donc
 * l'export ne peut contenir que les lignes que cet utilisateur a le droit de
 * lire. Un export écrit avec la clé service_role devrait filtrer lui-même sur
 * `user_id`, et une seule table oubliée dans ce filtre livrerait les données
 * d'un autre athlète. Ici, l'erreur est structurellement impossible.
 *
 * L'art. 20 ne porte que sur les données « fournies par » la personne, mais
 * l'art. 15 couvre toutes les données la concernant. On exporte donc aussi ce
 * que le coach a produit à son sujet (programmes, retours, documents
 * assignés) : c'est plus favorable à la personne, et c'est ce que la politique
 * de confidentialité annonce.
 */

/**
 * Une lecture de l'export : les lignes de `table` dont `column` vaut l'id de
 * l'utilisateur, avec ses droits (RLS). `select` liste les colonnes quand il
 * faut en écarter (secrets) ou embarquer une table enfant ; un embarquement
 * refusé est rejoué en `*` pour ne pas perdre la table parente.
 */
export interface ExportJob {
  table: string;
  column: string;
  select?: string;
}

/** Invitations staff sans `token` : le lien d'invitation est un secret. */
const STAFF_INVITATION_COLUMNS =
  "id, athlete_id, email, profession, permissions, can_edit_coach_content, invited_by, invited_by_role, used_at, used_by, expires_at, created_at";

const job = (table: string, column: string, select?: string): ExportJob => ({ table, column, select });

/**
 * Inventaire des tables contenant des données d'un utilisateur (schéma de
 * prod du 2026-11-08 : toutes les colonnes qui pointent vers `profiles` ou
 * `auth.users`). Une table lue par plusieurs colonnes (athlète d'un côté,
 * coach / staff de l'autre) est fusionnée sous un seul nom dans l'archive.
 *
 * Volontairement absentes :
 *  - secrets et état technique : `athlete_claims` (jeton du lien de première
 *    connexion), `provider_oauth_states` et `calendar_oauth_states` (vérificateur
 *    PKCE), `provider_tokens` et `calendar_tokens` (jetons, dans le Vault),
 *    `appointment_calendar` (file d'écriture vers l'agenda), `coach_api_rate` (compteur), `provider_fit_quota` ;
 *  - bibliothèques sans auteur et contenus de l'application (exercices
 *    officiels, grilles Hyrox, nouveautés, roadmap).
 * La nutrition et le wellness vivent dans `app_data` (clés `asp:*`), exporté
 * en entier.
 */
/**
 * Tables qui peuvent manquer sans que ce soit une erreur : santé (20261110100000) et weekly
 * review, absentes tant que leur migration n'est pas appliquée ; tables mortes, vides ou plus
 * écrites, à supprimer (P18) : l'export ne doit pas casser le jour de leur suppression.
 */
const OPTIONAL_TABLES = new Set([
  "wellness_entries", "body_weight_logs", "body_weight_milestones", "body_weight_goals", "weekly_reviews",
  "workout_rpe", "planning_blocks", "seasons", "test_results",
  // Suivi de la femme (20261128170000), absent tant que la migration n'est pas en prod.
  "female_tracking", "cycle_days", "female_intakes",
  // Feu du matin enregistré (20261129143000).
  "wellness_lights",
  // Notifications (20261221100000), absentes tant que la migration n'est pas en prod.
  "push_subscriptions", "notification_settings", "notification_log",
  // Bilans partagés (20261229111500), absents tant que la migration n'est pas en prod.
  "bilan_shares",
  // Semaine type et matériel (20261229120000), absents tant que la migration n'est pas en prod.
  "athlete_week_days", "athlete_equipment",
  // Rendez-vous (20261231120000), absents tant que la migration n'est pas en prod.
  "appointments", "appointment_series", "coach_booking_settings",
  // Agenda du coach (20261231180000), absent tant que la migration n'est pas en prod.
  "calendar_connections", "calendar_busy",
]);

export const EXPORT_JOBS: readonly ExportJob[] = [
  // ── Athlète : tout ce qui le concerne (`athlete_id`) ─────────────────────
  job("app_data", "athlete_id"),
  // Rendez-vous avec le coach, avec leur historique (qui, quand).
  job("appointments", "athlete_id", "*, appointment_history(*)"),
  job("appointment_series", "athlete_id"),
  // Santé (copie relationnelle d'app_data, migration 20261110100000) : lue
  // seulement si la table existe déjà en prod.
  job("wellness_entries", "athlete_id"),
  job("body_weight_logs", "athlete_id"),
  job("body_weight_milestones", "athlete_id"),
  job("body_weight_goals", "athlete_id"),
  // Suivi de la femme : réglage, questions du cycle, bilan d'entrée. Les « C'est
  // fait » du coach (female_alert_acks) sont une note de travail qu'elle ne lit pas.
  job("female_tracking", "athlete_id"),
  job("cycle_days", "athlete_id"),
  job("female_intakes", "athlete_id"),
  job("wellness_lights", "athlete_id"),
  job("athlete_co_coaches", "athlete_id"),
  job("athlete_equipment", "athlete_id"),
  job("athlete_life_events", "athlete_id"),
  job("athlete_profile_items", "athlete_id"),
  job("athlete_staff", "athlete_id"),
  job("athlete_week_days", "athlete_id"),
  job("athlete_test_results", "athlete_id", "*, athlete_test_values(*)"),
  job("competitions", "athlete_id"),
  job("cycles", "athlete_id", "*, microcycles(*)"),
  job("day_themes", "athlete_id"),
  job("doc_assignments", "athlete_id"),
  job("doc_comments", "athlete_id"),
  job("doc_schedule", "athlete_id"),
  job("docs", "athlete_id"),
  job("energy_session_assignments", "athlete_id"),
  job("energy_sessions", "athlete_id"),
  job("exercise_pr_logs", "athlete_id"),
  job("habit_logs", "athlete_id"),
  job("habits", "athlete_id"),
  job("hyrox_race_plans", "athlete_id"),
  job("hyrox_results", "athlete_id"),
  job("hyrox_season_goals", "athlete_id"),
  job("hyrox_test_analyses", "athlete_id", "*, hyrox_test_axes_drafts(*)"),
  job("macrocycles", "athlete_id", "*, mesocycles(*)"),
  job("measurement_logs", "athlete_id"),
  job("medical_entries", "athlete_id"),
  job("injury_followups", "athlete_id"),
  job("injury_stage_history", "athlete_id"),
  job("performance_logs", "athlete_id"),
  job("performance_notifications", "athlete_id"),
  job("planning_blocks", "athlete_id"),
  // Journal des séances déplacées, annulées, retirées (qui, quand, pourquoi).
  job("session_events", "athlete_id"),
  // Montres connectées : état des connexions (aucun jeton : ils sont dans
  // `provider_tokens`, illisible côté client, et dans le Vault), activités et
  // données quotidiennes, avec la mention de provenance « Garmin [appareil] ».
  job("provider_activities", "athlete_id"),
  // Détail des activités : séries seconde par seconde, tours, séries de muscu.
  job("activity_laps", "athlete_id"),
  job("activity_plan_links", "athlete_id"),
  job("activity_sets", "athlete_id"),
  job("activity_streams", "athlete_id"),
  job("activity_zone_summaries", "athlete_id"),
  job("hr_zone_models", "athlete_id"),
  job(
    "provider_connections", "athlete_id",
    "id, athlete_id, provider, status, external_user_id, api_host, granted_scopes, push_workouts, connected_at, last_sync_at, synced_through, last_error, updated_at",
  ),
  // Séances Agon publiées sur la montre (identifiants Garmin, état, dernière erreur).
  job("provider_workout_pushes", "athlete_id"),
  job("provider_dailies", "athlete_id"),
  // Séries de la journée (FC, stress, Body Battery, SpO2…) et activités détectées.
  job("provider_intraday", "athlete_id"),
  job("provider_moveiq", "athlete_id"),
  // Tout ce que Garmin a envoyé, tel quel (échantillons et .FIT : chemins
  // vers le bucket privé `provider-raw`, lisible par l'athlète lui-même).
  job("provider_raw_records", "athlete_id"),
  job("seasons", "athlete_id"),
  job("staff_invitations", "athlete_id", STAFF_INVITATION_COLUMNS),
  job("test_results", "athlete_id"),
  job("test_sessions", "athlete_id"),
  job("weekly_retours", "athlete_id"),
  // Bilans de période partagés par le coach (chiffres figés).
  job("bilan_shares", "athlete_id"),
  job("weekly_reviews", "athlete_id"),
  job("workout_logs", "athlete_id", "*, workout_exercise_comments(*)"),
  job("workout_rpe", "athlete_id"),

  // ── Compte (`user_id`) ───────────────────────────────────────────────────
  job("app_update_reads", "user_id"),
  job("citation_likes", "user_id"),
  job("roadmap_votes", "user_id"),
  job("user_consents", "user_id"),
  // Notifications (20261221100000) : appareils sans l'adresse d'envoi ni les
  // clés de chiffrement, réglages, notifications envoyées. `notification_events`
  // (file interne, illisible côté client) part avec le compte, sans export.
  job("push_subscriptions", "user_id", "id, user_id, platform, created_at, last_seen_at, last_success_at"),
  job("notification_settings", "user_id"),
  job("notification_log", "user_id"),

  // ── Ce que la personne a écrit ailleurs ──────────────────────────────────
  job("app_feedback", "author_id"),
  job("doc_comments", "author_id"),

  // ── Co-coach et staff : les liens vus de l'autre côté ────────────────────
  job("athlete_co_coaches", "co_coach_id"),
  job("athlete_staff", "staff_id"),
  job("staff_invitations", "invited_by", STAFF_INVITATION_COLUMNS),
  job("staff_invitations", "used_by", STAFF_INVITATION_COLUMNS),

  // ── Coach : rendez-vous et disponibilités ───────────
  job("appointments", "coach_id", "*, appointment_history(*)"),
  job("appointment_series", "coach_id"),
  job("coach_booking_settings", "coach_id"),
  // Agenda Google : connexion et heures prises. Ni jetons (Vault), ni verrous de synchro.
  job("calendar_connections", "coach_id", "coach_id, provider, status, calendar_id, calendar_name, connected_at, last_pull_at"),
  job("calendar_busy", "coach_id"),

  // ── Coach : assistant IA, fiches et bibliothèques ───────────
  // Jamais la clé ni son empreinte : nom et dates seulement.
  job("coach_api_keys", "coach_id", "id, coach_id, name, created_at, last_used_at, revoked_at"),
  job("coach_api_drafts", "coach_id"),
  job("coach_api_access_log", "coach_id"),
  // Fiches : métadonnées et chemin du fichier (`file_path`), pas le fichier.
  job("docs", "coach_id"),
  job("physical_qualities", "coach_id"),
  job("specific_blocks", "coach_id"),
  job("specific_sports", "coach_id"),
  job("training_methods", "created_by"),
  job("exercises", "created_by"),
  job("test_definitions", "created_by", "*, test_variables(*)"),
];

/**
 * Colonnes qui ne sortent jamais, même si une lecture `*` les ramène (filet de
 * sécurité : un `select` explicite les écarte déjà).
 */
const SECRET_COLUMNS = new Set([
  "key_hash", "token", "code_verifier", "sync_lock_token", "access_secret_id", "refresh_secret_id",
]);

/** Retire les colonnes secrètes, y compris dans les tables embarquées. */
export function stripSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_COLUMNS.has(k)) continue;
    out[k] = v && typeof v === "object" ? stripSecrets(v) : v;
  }
  return out;
}

/** Fusionne deux lectures d'une même table (par `id`, sinon par contenu). */
function mergeRows(a: unknown[], b: unknown[]): unknown[] {
  const keyOf = (r: unknown) => {
    const id = r && typeof r === "object" ? (r as Record<string, unknown>).id : undefined;
    return typeof id === "string" || typeof id === "number" ? `id:${id}` : `json:${JSON.stringify(r)}`;
  };
  const seen = new Set(a.map(keyOf));
  return [...a, ...b.filter((r) => !seen.has(keyOf(r)))];
}

export interface ExportResult {
  payload: unknown;
  /** Tables qui n'ont pu être lues, avec le motif. Jamais masqué à l'utilisateur. */
  failures: { table: string; reason: string }[];
  rowCount: number;
}

/**
 * Mention de provenance sur chaque ligne de montre exportée.
 *
 * Les conditions Garmin exigent l'attribution « Garmin [modèle] » dans les
 * exports aussi, pas seulement à l'écran : un fichier transmis à un tiers ne
 * doit pas présenter une donnée Garmin comme anonyme. La colonne `source` le
 * dit pour une machine ; `attribution` le dit pour une personne.
 */
export function withAttribution(table: string, rows: unknown[]): unknown[] {
  // Toute table de données de montre : provider_* (sauf connexions) et activity_*.
  const watchData = (table.startsWith("provider_") && table !== "provider_connections") || table.startsWith("activity_");
  if (!watchData) return rows;
  return rows.map((r) => {
    if (!r || typeof r !== "object") return r;
    const row = r as Record<string, unknown>;
    if (typeof row.source !== "string") return row;
    const payload = row.payload && typeof row.payload === "object" ? (row.payload as Record<string, unknown>) : {};
    const device = typeof row.device_name === "string"
      ? row.device_name
      : typeof payload.deviceName === "string" ? payload.deviceName : null;
    return { attribution: providerAttribution(row.source, device), ...row };
  });
}

/** Durée des liens vers les fichiers bruts : 7 jours, le temps de les télécharger. */
export const RAW_FILE_LINK_DAYS = 7;

export interface RawFileRef {
  path: string;
  /** `samples` = échantillons seconde par seconde (.json.gz) ; `file` = fichier d'origine (.FIT). */
  kind: "samples" | "file";
  source: string | null;
  summary_type: string | null;
  summary_id: string | null;
}

/**
 * Fichiers du bucket `provider-raw` cités par les lignes `provider_raw_records`
 * exportées (`samples_path`, `file_path`). Un chemin cité deux fois n'apparaît
 * qu'une fois.
 */
export function rawFileRefs(rows: unknown[]): RawFileRef[] {
  const out: RawFileRef[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const row = r as Record<string, unknown>;
    const base = {
      source: typeof row.source === "string" ? row.source : null,
      summary_type: typeof row.summary_type === "string" ? row.summary_type : null,
      summary_id: typeof row.summary_id === "string" ? row.summary_id : null,
    };
    for (const [col, kind] of [["samples_path", "samples"], ["file_path", "file"]] as const) {
      const path = row[col];
      if (typeof path !== "string" || path === "" || seen.has(path)) continue;
      seen.add(path);
      out.push({ path, kind, ...base });
    }
  }
  return out;
}

/**
 * Construit l'archive JSON des données de l'utilisateur.
 *
 * Une table illisible n'interrompt pas l'export : elle est consignée dans
 * `failures` et reportée à l'utilisateur. Un export partiel annoncé comme tel
 * vaut mieux qu'un bouton qui échoue sans rien livrer.
 */
export async function buildDataExport(userId: string): Promise<ExportResult> {
  const tables: Record<string, unknown[]> = {};
  const failures: { table: string; reason: string }[] = [];

  let profile: unknown = null;
  try {
    profile = await getProfile(userId);
  } catch (e) {
    failures.push({ table: "profiles", reason: e instanceof Error ? e.message : String(e) });
  }

  for (const j of EXPORT_JOBS) {
    let rows: unknown[];
    try {
      rows = await readOwnRows(j.table, j.column, userId, j.select);
    } catch (e) {
      // Table pas encore créée en prod (migration à venir) : rien à exporter,
      // pas un échec.
      if (OPTIONAL_TABLES.has(j.table) && tableMissing(e)) continue;
      const reason = e instanceof Error ? e.message : String(e);
      // Embarquement refusé : la table parente seule, l'échec reste signalé.
      if (j.select?.includes("(")) {
        try {
          rows = await readOwnRows(j.table, j.column, userId);
          failures.push({ table: `${j.table} (${j.select})`, reason });
        } catch (e2) {
          failures.push({ table: `${j.table}.${j.column}`, reason: e2 instanceof Error ? e2.message : String(e2) });
          continue;
        }
      } else {
        failures.push({ table: `${j.table}.${j.column}`, reason });
        continue;
      }
    }
    if (rows.length === 0) continue;
    const clean = withAttribution(j.table, stripSecrets(rows) as unknown[]);
    tables[j.table] = mergeRows(tables[j.table] ?? [], clean);
  }
  const rowCount = Object.values(tables).reduce((n, rows) => n + rows.length, 0);

  // Fichiers bruts de montre (P37) : liens signés, valables RAW_FILE_LINK_DAYS jours.
  const refs = rawFileRefs(tables.provider_raw_records ?? []);
  let rawFiles: unknown[] = [];
  if (refs.length > 0) {
    const expiresAt = new Date(Date.now() + RAW_FILE_LINK_DAYS * 86_400_000).toISOString();
    try {
      const urls = await signOwnRawFiles(refs.map((f) => f.path), RAW_FILE_LINK_DAYS * 86_400);
      rawFiles = withAttribution("provider_raw_files", refs.map((f) => ({
        bucket: PROVIDER_RAW_BUCKET,
        ...f,
        url: urls[f.path] ?? null,
        url_expires_at: urls[f.path] ? expiresAt : null,
      })));
      const missing = refs.filter((f) => !urls[f.path]).length;
      if (missing > 0) failures.push({ table: "provider_raw_files", reason: `${missing} fichier(s) introuvable(s) dans le stockage` });
    } catch (e) {
      failures.push({ table: "provider_raw_files", reason: e instanceof Error ? e.message : String(e) });
      rawFiles = refs.map((f) => ({ bucket: PROVIDER_RAW_BUCKET, ...f, url: null, url_expires_at: null }));
    }
  }

  const payload = {
    _export: {
      application: "Agon",
      generated_at: new Date().toISOString(),
      subject_id: userId,
      format: "JSON",
      basis: "RGPD art. 15 (droit d'accès) et art. 20 (portabilité)",
      note:
        "Export réalisé avec vos propres droits d'accès : il contient exactement les données que votre compte peut lire. " +
        "Les fichiers (fiches, photos de tests) ne sont pas inclus dans ce JSON ; " +
        "leurs chemins figurent dans les tables correspondantes (file_path, image_path) et ils restent téléchargeables depuis l'application. " +
        `Les fichiers bruts de vos montres (échantillons .json.gz, fichiers .FIT d'origine) sont listés dans « provider_raw_files » avec un lien de téléchargement valable ${RAW_FILE_LINK_DAYS} jours ; ` +
        "au-delà, refaites un export pour obtenir de nouveaux liens. " +
        "Les secrets (clés d'API, jetons de liens et de montres) ne sont jamais exportés.",
      tables_empty_omitted: true,
      tables_unreadable: failures,
    },
    // Données du compte, dont la date de naissance (`birth_date`).
    profile: profile ?? null,
    ...tables,
    ...(rawFiles.length > 0 ? { provider_raw_files: rawFiles } : {}),
  };

  return { payload, failures, rowCount };
}

/** Déclenche le téléchargement du JSON. Nom de fichier daté, pour l'archivage. */
export function downloadExport(payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `agon-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Sans revoke, le blob reste en mémoire tant que l'onglet vit.
  URL.revokeObjectURL(url);
}
