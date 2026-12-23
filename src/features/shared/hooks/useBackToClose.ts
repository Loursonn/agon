import { useEffect, useRef } from "react";

const KEY = "agonOverlays";
let seq = 0;

function openOverlays(): string[] {
  const stack = (window.history.state as Record<string, unknown> | null)?.[KEY];
  return Array.isArray(stack) ? (stack as string[]) : [];
}

/**
 * Le retour (Android, navigateur) ferme la fenêtre ouverte au lieu de quitter
 * la page. À appeler dans un composant monté seulement tant que la fenêtre est
 * ouverte ; deux fenêtres empilées se ferment une par une.
 *
 * L'ouverture ajoute une entrée d'historique sur la même adresse (l'état de
 * React Router est gardé) ; une fermeture par l'écran la retire. Un bouton de
 * la fenêtre qui change de page doit naviguer avec `replace: true`, pour
 * prendre la place de cette entrée.
 */
export function useBackToClose(onClose: () => void): void {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  const token = useRef<string | null>(null);

  useEffect(() => {
    // Unique même après un rechargement : le navigateur garde l'ancien état.
    const mine = (token.current ??= `${Date.now().toString(36)}-${++seq}`);
    window.history.pushState({ ...window.history.state, [KEY]: [...openOverlays(), mine] }, "");

    const onPop = () => { if (!openOverlays().includes(mine)) close.current(); };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // Après coup : si la fermeture a changé de page, l'entrée n'est plus la nôtre.
      setTimeout(() => { if (openOverlays().at(-1) === mine) window.history.back(); }, 0);
    };
  }, []);
}
