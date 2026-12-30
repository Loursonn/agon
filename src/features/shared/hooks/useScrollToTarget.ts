import { useCallback, useRef } from "react";

/** À poser en `ref` sur l'élément visé par un lien : l'amène à l'écran une seule fois. */
export function useScrollToTarget() {
  const done = useRef(false);
  return useCallback((el: HTMLElement | null) => {
    if (!el || done.current) return;
    done.current = true;
    el.scrollIntoView?.({ block: "center" });
  }, []);
}
