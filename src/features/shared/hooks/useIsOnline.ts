import { useSyncExternalStore } from "react";
import { onlineManager } from "@tanstack/react-query";

const subscribe = (cb: () => void) => onlineManager.subscribe(cb);
const read = () => onlineManager.isOnline();

/** L'app a-t-elle du réseau ? (même source que le bandeau hors ligne) */
export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}
