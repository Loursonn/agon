/**
 * Fichier de page introuvable après une mise en ligne.
 *
 * Chaque build donne un nouveau nom aux morceaux de l'app et les anciens
 * disparaissent du serveur : un onglet ouvert avant la mise en ligne demande
 * un fichier qui n'existe plus. La page est alors déjà perdue, recharger ne
 * coupe rien. On recharge une fois tout seul, puis on laisse un bouton.
 */

/** Messages de Chrome, Firefox et Safari, et celui de Vite pour les CSS. */
const CHUNK_ERROR =
  /dynamically imported module|importing a module script failed|not a valid JavaScript MIME type|unable to preload css/i;

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR.test(error.message);
}

export const RELOAD_KEY = "agon:chunk-reload-at";
/** Un nouvel échec dans ce délai : recharger ne suffit pas, on s'arrête là (pas de boucle). */
export const RELOAD_GAP_MS = 60_000;

/** Peut-on recharger sans demander ? Note le passage : `true` une seule fois par délai. */
export function claimAutoReload(storage: Pick<Storage, "getItem" | "setItem">, now: number, online: boolean): boolean {
  if (!online) return false;
  try {
    const last = Number(storage.getItem(RELOAD_KEY));
    if (last && now - last < RELOAD_GAP_MS) return false;
    storage.setItem(RELOAD_KEY, String(now));
    return true;
  } catch {
    return false; // sans mémoire du passage précédent, risque de boucle
  }
}

/** Active la version en attente, s'il y en a une, pour ne pas recharger l'ancienne. */
async function activateWaitingVersion(): Promise<void> {
  const sw = navigator.serviceWorker;
  const waiting = (await sw?.getRegistration())?.waiting;
  if (!waiting) return;
  await new Promise<void>((resolve) => {
    sw.addEventListener("controllerchange", () => resolve(), { once: true });
    setTimeout(resolve, 2_000);
    waiting.postMessage({ type: "SKIP_WAITING" });
  });
}

/**
 * `dropCache` (bouton seulement) : vide aussi la copie hors ligne de l'app, qui
 * a pu garder un mauvais fichier. Les saisies et les données n'y sont pas
 * (IndexedDB, localStorage), et l'inscription aux notifications est gardée.
 */
export async function reloadToLatest(dropCache = false): Promise<void> {
  try {
    await activateWaitingVersion();
    if (dropCache && navigator.onLine && typeof caches !== "undefined") {
      const names = (await caches.keys()).filter((n) => n.startsWith("workbox-precache"));
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch { /* on recharge quand même */ }
  window.location.reload();
}
