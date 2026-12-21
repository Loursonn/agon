/* Notifications push d'Agon, chargé dans le service worker généré par
 * vite-plugin-pwa (workbox.importScripts, vite.config.ts).
 *
 * Le message arrive chiffré pour cet appareil : { title, body, url, tag }
 * (supabase/functions/_shared/notificationText.ts). Safari retire
 * l'abonnement d'un site qui reçoit un push sans afficher de notification :
 * on en affiche toujours une.
 */
/* eslint-disable no-restricted-globals */

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Agon";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      tag: data.tag || "agon",
      icon: "/brand/agon-app-icon-192.png",
      badge: "/brand/agon-app-icon-192.png",
      lang: "fr",
      data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/athlete" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "/athlete";
  const target = new URL(path, self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of all) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      await client.focus();
      if ("navigate" in client) {
        try { await client.navigate(target); } catch (e) { /* onglet non contrôlé : reste sur sa page */ }
      }
      return;
    }
    await self.clients.openWindow(target);
  })());
});

/* L'app vérifie que le service worker actif sait recevoir les notifications
 * (une ancienne version, encore active, ne le sait pas). */
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "AGON_PUSH_PING" && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ type: "AGON_PUSH_PONG", version: 1 });
  }
});
