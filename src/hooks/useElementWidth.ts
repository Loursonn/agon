import { useCallback, useRef, useState } from "react";

/**
 * Largeur réelle d'un bloc (px), suivie quand elle change ; `null` tant qu'elle
 * n'est pas mesurable. À préférer à la largeur de l'écran quand le bloc peut
 * vivre à côté d'un menu (aperçu coach de la vue athlète).
 */
export function useElementWidth<T extends HTMLElement>(): [(el: T | null) => void, number | null] {
  const [width, setWidth] = useState<number | null>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measured = Math.round(el.getBoundingClientRect().width);
    if (measured > 0) setWidth(measured);
    observer.current = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    observer.current.observe(el);
  }, []);
  return [ref, width];
}
