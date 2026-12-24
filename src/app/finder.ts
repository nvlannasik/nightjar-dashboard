import { useSyncExternalStore } from "react";

// Whether the finder is open, kept outside React so the phone's bar, the rail and a key can all open it.
let open = false;
const listeners = new Set<() => void>();
function set(v: boolean) {
  if (open === v) return;
  open = v;
  listeners.forEach((l) => l());
}

export const openFinder = (): void => set(true);
export const closeFinder = (): void => set(false);

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useFinderOpen = (): boolean => useSyncExternalStore(subscribe, () => open, () => false);

/** What the key is called on this device. Both keys open it everywhere; this is only what is printed. */
export function shortcutLabel(): string {
  const p = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform ?? "";
  return /mac|iphone|ipad/i.test(p) ? "\u2318K" : "Ctrl K";
}
