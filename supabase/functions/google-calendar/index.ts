import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isServiceRoleBearer } from "../_shared/auth.ts";
import { handleCalendar } from "../_shared/calendar/handler.ts";

/**
 * Agenda Google du coach : connexion, choix de l'agenda, synchro, événements
 * existants. Conception : docs/RENDEZ_VOUS.md.
 *
 * Appelants : le cron `google-calendar` (service_role, toutes les 5 min), le
 * coach et l'athlète (leur JWT). Aucun titre d'événement n'est journalisé, ni
 * envoyé à un athlète ou à une IA.
 *
 * Secrets : GOOGLE_CALENDAR_CLIENT_ID, GOOGLE_CALENDAR_CLIENT_SECRET, APP_URL.
 * Facultatif : GOOGLE_CALENDAR_DEV_ORIGIN (http://localhost:5173, base de test).
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!bearer) return json({ error: "non_autorise" }, 401);
    const input = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options);
    const isService = await isServiceRoleBearer(bearer);

    let userId: string | null = null;
    if (!isService) {
      const { data, error } = await admin.auth.getUser(bearer);
      if (error || !data.user) return json({ error: "non_autorise" }, 401);
      userId = data.user.id;
    }
    const clientId = Deno.env.get("GOOGLE_CALENDAR_CLIENT_ID");
    const clientSecret = Deno.env.get("GOOGLE_CALENDAR_CLIENT_SECRET");
    const origins = [Deno.env.get("APP_URL"), Deno.env.get("GOOGLE_CALENDAR_DEV_ORIGIN")]
      .filter((o): o is string => !!o).map((o) => o.replace(/\/+$/, ""));

    const r = await handleCalendar({
      admin,
      asUser: isService ? null : createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { ...options, global: { headers: { Authorization: `Bearer ${bearer}` } } }),
      userId,
      client: clientId && clientSecret ? { clientId, clientSecret } : null,
      origins,
    }, input, isService);
    return json(r.body, r.status);
  } catch (err) {
    console.error("google-calendar", err instanceof Error ? err.message : "erreur");
    return json({ error: "interne" }, 500);
  }
});
