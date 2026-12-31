import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isServiceRoleBearer } from "../_shared/auth.ts";
import { dispatchAll, type ClaimedNotification, type DispatchDeps } from "../_shared/notificationDispatch.ts";
import { sendWebPush, type VapidKeys } from "../_shared/webPush.ts";

/**
 * Notifications push des athlètes et de leurs coachs (Web Push).
 *
 * Deux appelants :
 *   - le cron `notifications-dispatch` (porteur = clé service_role, toutes les
 *     15 min de 7 h à 21 h, heure de Paris) : `notification_claim_due` réserve
 *     ce qui est dû — plafond 3 par jour, créneaux 8 h / 11 h / 19 h, retour du
 *     coach au plus 1 par heure — et `notification_claim_due_team` ce qui est dû
 *     aux coachs, `notification_claim_due_appointments` les rendez-vous (hors
 *     plafond) ; la fonction envoie le tout ;
 *   - l'utilisateur lui-même (son JWT) avec `{"test": true}` (et `"coach": true`
 *     depuis l'espace coach) : une notification d'essai sur ses appareils, 1 par
 *     minute, 10 par jour ;
 *   - le coach (son JWT) avec `{"nudge_athlete": "<id>"}` : « Ton coach attend
 *     ton wellness », 1 par minute et par athlète, hors plafond de 3 par jour
 *     (`notification_coach_nudge` vérifie que c'est bien son athlète).
 *
 * Secrets : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT. Sans eux, rien
 * n'est réservé ni envoyé.
 * Journaux : des nombres seulement. Conception : docs/NOTIFICATIONS_ATHLETE.md.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function vapidFromEnv(): VapidKeys | null {
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT");
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const vapid = vapidFromEnv();
  if (!vapid) return json({ error: "Notifications non configurées" }, 503);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const deps: DispatchDeps = {
    subscriptions: async (userId) => {
      const { data, error } = await admin
        .from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", userId);
      if (error) throw new Error(`abonnements : ${error.message}`);
      return data ?? [];
    },
    send: async (sub, message, topic) => (await sendWebPush(sub, message, vapid, { topic })).outcome,
    report: async (logId, delivered, ok, gone, failed) => {
      const { error } = await admin.rpc("notification_report", {
        p_log_id: logId, p_delivered: delivered,
        p_ok_endpoints: ok, p_gone_endpoints: gone, p_failed_endpoints: failed,
      });
      if (error) throw new Error(`compte rendu : ${error.message}`);
    },
  };

  const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();

  try {
    // ── Cron ──
    if (await isServiceRoleBearer(bearer)) {
      const p_now = new Date().toISOString();
      const athletes = await admin.rpc("notification_claim_due", { p_now });
      if (athletes.error) throw new Error(`réservation : ${athletes.error.message}`);
      // Une panne côté coachs n'empêche pas l'envoi de ce qui est réservé pour les athlètes.
      const coaches = await admin.rpc("notification_claim_due_team", { p_now });
      if (coaches.error) console.error("notifications-dispatch", `réservation coachs : ${coaches.error.message}`);
      const appointments = await admin.rpc("notification_claim_due_appointments", { p_now });
      if (appointments.error) console.error("notifications-dispatch", `réservation rendez-vous : ${appointments.error.message}`);
      const report = await dispatchAll(
        [...(appointments.data ?? []), ...(athletes.data ?? []), ...(coaches.data ?? [])] as ClaimedNotification[], deps);
      console.log("notifications-dispatch", JSON.stringify(report));
      return json(report);
    }

    // ── Essai demandé par l'utilisateur ──
    const { data: auth, error: authError } = await admin.auth.getUser(bearer);
    if (authError || !auth.user) return json({ error: "Non autorisé" }, 401);
    const body = await req.json().catch(() => ({}));

    // ── Relance wellness envoyée par le coach ──
    if (typeof body?.nudge_athlete === "string") {
      const asCoach = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${bearer}` } },
      });
      const { data, error } = await asCoach.rpc("notification_coach_nudge", { p_athlete: body.nudge_athlete });
      if (error) throw new Error(`relance : ${error.message}`);
      const row = (Array.isArray(data) ? data[0] : data) as { log_id: string | null; status: string } | null;
      const status = row?.status ?? "forbidden";
      if (status === "forbidden") return json({ error: "Non autorisé" }, 403);
      if (status !== "ok" || !row?.log_id) return json({ delivered: false, status });
      const report = await dispatchAll([{ log_id: row.log_id, user_id: body.nudge_athlete, kind: "nudge", parts: {} }], deps);
      return json({ delivered: report.delivered > 0, status: report.delivered > 0 ? "ok" : "not_delivered" });
    }

    if (body?.test !== true) return json({ error: "Requête invalide" }, 400);

    const { data: logId, error } = await admin.rpc("notification_claim_test", { p_user: auth.user.id });
    if (error) throw new Error(`essai : ${error.message}`);
    if (!logId) return json({ error: "Trop d'essais, réessaie dans une minute." }, 429);

    const report = await dispatchAll([{ log_id: logId as string, user_id: auth.user.id, kind: "test", parts: { coach: body.coach === true } }], deps);
    return json({ delivered: report.delivered > 0, gone: report.gone, failed: report.failed });
  } catch (err) {
    console.error("notifications-dispatch", err instanceof Error ? err.message : "erreur");
    return json({ error: "Erreur interne" }, 500);
  }
});
