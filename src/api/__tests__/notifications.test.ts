import { afterEach, describe, expect, it } from "vitest";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";
import {
  DEFAULT_NOTIFICATION_SETTINGS, getAthletesNotificationStatus, getNotificationSettings, getPushDevices,
  notificationKeys, registerPushSubscription, setNotificationSetting, unregisterPushSubscription,
} from "@/api/notifications";

afterEach(() => setDbForTests(null));

describe("api/notifications", () => {
  it("réglages : tout activé par défaut, puis un type coupé", async () => {
    const { db, tables } = fakeDb({});
    setDbForTests(db);
    expect(await getNotificationSettings("a")).toEqual(DEFAULT_NOTIFICATION_SETTINGS);
    await setNotificationSetting("a", "wellness", false);
    expect(tables.notification_settings[0]).toMatchObject({ user_id: "a", wellness: false });
    expect(await getNotificationSettings("a")).toEqual({ ...DEFAULT_NOTIFICATION_SETTINGS, wellness: false });
    setDbForTests(fakeDb({}, { table: "notification_settings", op: "select" }).db);
    await expect(getNotificationSettings("a")).rejects.toThrow(/réglages de notifications/);
  });

  it("appareils de l'utilisateur seulement", async () => {
    setDbForTests(fakeDb({ push_subscriptions: [
      { user_id: "a", endpoint: "https://p/1", platform: "ios", created_at: "2026-12-01", last_success_at: null },
      { user_id: "b", endpoint: "https://p/2", platform: "android", created_at: "2026-12-01", last_success_at: null },
    ] }).db);
    expect((await getPushDevices("a")).map((d) => d.endpoint)).toEqual(["https://p/1"]);
  });

  it("abonnement : arguments des RPC, erreur remontée", async () => {
    const calls: Record<string, unknown>[] = [];
    setDbForTests(fakeDb({}, undefined, {
      register_push_subscription: (args) => { calls.push(args); },
      unregister_push_subscription: (args) => { calls.push(args); },
    }).db);
    await registerPushSubscription({ endpoint: "https://p/1", p256dh: "k", auth: "s", platform: "android" });
    await unregisterPushSubscription("https://p/1");
    expect(calls).toEqual([
      { p_endpoint: "https://p/1", p_p256dh: "k", p_auth: "s", p_platform: "android" },
      { p_endpoint: "https://p/1" },
    ]);
    setDbForTests(fakeDb({}, { table: "register_push_subscription", op: "rpc" }).db);
    await expect(registerPushSubscription({ endpoint: "https://p/1", p256dh: "k", auth: "s", platform: "ios" }))
      .rejects.toThrow(/Activation des notifications impossible/);
  });

  it("vue coach : appareils par athlète, rien à demander sans athlète", async () => {
    setDbForTests(fakeDb({}, undefined, {
      notification_status_for_athletes: (args) =>
        (args.p_athlete_ids as string[]).map((id) => ({ athlete_id: id, devices: id === "a" ? 2 : 0 })),
    }).db);
    expect(await getAthletesNotificationStatus(["a", "b"])).toEqual({ a: 2, b: 0 });
    expect(await getAthletesNotificationStatus([])).toEqual({});
    expect(notificationKeys.coachStatus("c", ["b", "a"])).toEqual(notificationKeys.coachStatus("c", ["a", "b"]));
  });
});
