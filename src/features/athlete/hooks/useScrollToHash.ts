import { useEffect } from "react";

const FOLLOW_MS = 3000;
const USER_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * Amène à la section visée par l'ancre de l'URL. La page grandit pendant que ses données arrivent :
 * on se recale donc quelques secondes, et on s'arrête dès que la personne touche l'écran.
 */
export function useScrollToHash(hash: string) {
  useEffect(() => {
    if (!hash) return;
    const go = () => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(go);
    const start = window.setTimeout(() => { go(); observer?.observe(document.body); }, 150);
    const end = window.setTimeout(() => stop(), FOLLOW_MS);
    function stop() {
      window.clearTimeout(start);
      window.clearTimeout(end);
      observer?.disconnect();
      USER_EVENTS.forEach((e) => window.removeEventListener(e, stop));
    }
    USER_EVENTS.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    return stop;
  }, [hash]);
}
