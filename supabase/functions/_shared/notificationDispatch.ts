/**
 * Distribution d'une notification réservée (`notification_log`) sur tous les
 * appareils de son destinataire, puis compte rendu à la base. Pur : la base et
 * l'envoi sont injectés (tests vitest, Edge Function `notifications-dispatch`).
 *
 * Journaux : des nombres seulement, jamais d'identifiant ni d'adresse
 * d'abonnement.
 */
import { composeNotification, type NotificationKind } from "./notificationText.ts";
import type { PushOutcome, PushSubscriptionKeys } from "./webPush.ts";

export interface ClaimedNotification {
  log_id: string;
  user_id: string;
  kind: NotificationKind;
  parts: Record<string, unknown> | null;
}

export interface DispatchDeps {
  subscriptions(userId: string): Promise<PushSubscriptionKeys[]>;
  send(sub: PushSubscriptionKeys, message: unknown, topic: string): Promise<PushOutcome>;
  report(logId: string, delivered: number, ok: string[], gone: string[], failed: string[]): Promise<void>;
}

export interface DispatchReport {
  notifications: number;
  delivered: number;
  gone: number;
  failed: number;
}

export async function dispatchOne(n: ClaimedNotification, deps: DispatchDeps): Promise<{ ok: number; gone: number; failed: number }> {
  const message = composeNotification(n.kind, n.parts ?? {});
  const subs = message ? await deps.subscriptions(n.user_id) : [];
  const ok: string[] = [];
  const gone: string[] = [];
  const failed: string[] = [];
  await Promise.all(subs.map(async (s) => {
    let outcome: PushOutcome;
    try {
      outcome = await deps.send(s, message, message!.tag);
    } catch {
      outcome = "failed";
    }
    (outcome === "ok" ? ok : outcome === "gone" ? gone : failed).push(s.endpoint);
  }));
  await deps.report(n.log_id, ok.length, ok, gone, failed);
  return { ok: ok.length, gone: gone.length, failed: failed.length };
}

export async function dispatchAll(claimed: ClaimedNotification[], deps: DispatchDeps): Promise<DispatchReport> {
  const r: DispatchReport = { notifications: claimed.length, delivered: 0, gone: 0, failed: 0 };
  for (const n of claimed) {
    const one = await dispatchOne(n, deps);
    if (one.ok > 0) r.delivered += 1;
    r.gone += one.gone;
    r.failed += one.failed;
  }
  return r;
}
