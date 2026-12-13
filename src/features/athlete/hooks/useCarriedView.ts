import { useCallback, useSyncExternalStore } from "react";
import type { CarriedView } from "@/lib/weekly-review";

/**
 * Réglage de l'athlète : sports portés (vélo, rameur, ski, rando…) en un seul
 * total ou sport par sport, dans le bilan de la semaine et l'image partagée.
 * Simple préférence d'affichage, gardée sur l'appareil (aucune donnée de santé).
 */
const KEY = "agon:bilan:sports-portes";
const EVENT = "agon:carried-view";

function read(): CarriedView {
  try {
    return localStorage.getItem(KEY) === "group" ? "group" : "detail";
  } catch {
    return "detail";
  }
}

function subscribe(cb: () => void): () => void {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(EVENT, cb); };
}

export function useCarriedView(): [CarriedView, (v: CarriedView) => void] {
  const view = useSyncExternalStore(subscribe, read, () => "detail" as CarriedView);
  const set = useCallback((v: CarriedView) => {
    try { localStorage.setItem(KEY, v); } catch { /* navigation privée : réglage non gardé */ }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [view, set];
}
