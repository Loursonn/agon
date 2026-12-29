/**
 * Installation en un geste sur Android (et Chrome / Edge sur ordinateur) :
 * le navigateur envoie `beforeinstallprompt` au démarrage, souvent avant que
 * le guide soit affiché. On le garde pour le bouton « Installer Agon ».
 * Safari et Firefox ne l'envoient pas : le guide montre alors les étapes.
 */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let pending: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function captureInstallPrompt(target: EventTarget = window): void {
  target.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    pending = e as InstallPromptEvent;
    emit();
  });
  target.addEventListener("appinstalled", () => { pending = null; emit(); });
}

export const canPromptInstall = (): boolean => pending !== null;

export function subscribeInstallPrompt(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Ouvre la fenêtre d'installation. Vrai si l'utilisateur a accepté. */
export async function promptInstall(): Promise<boolean> {
  const event = pending;
  if (!event) return false;
  // Le navigateur n'accepte qu'un appel par événement.
  pending = null;
  emit();
  await event.prompt();
  return (await event.userChoice).outcome === "accepted";
}
