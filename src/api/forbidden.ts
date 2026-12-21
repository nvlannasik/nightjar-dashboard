import { useSyncExternalStore } from "react";

// One shared answer to "an API call came back 403": the shell swaps its page area for Forbidden
// (and clears it on the next navigation), so no page has to handle a 403 itself.
let on = false;
const subs = new Set<() => void>();
export function setForbidden(v: boolean): void {
  if (on === v) return;
  on = v;
  subs.forEach((f) => f());
}
export const useForbidden = (): boolean =>
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => on);
