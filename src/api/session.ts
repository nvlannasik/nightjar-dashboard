import { useSyncExternalStore } from "react";

// "A 401 came back on a call while signed in": the session ended under the reader. It is the only
// thing that tells that apart, on the sign-in page, from a first visit or from signing out (the
// address is the same in all three). Set by the API client BEFORE it clears `me`, because clearing
// `me` makes RequireAuth navigate too, and the page it lands on must already know.
let ended = false;
const subs = new Set<() => void>();
export function setSessionEnded(v: boolean): void {
  if (ended === v) return;
  ended = v;
  subs.forEach((f) => f());
}
export const useSessionEnded = (): boolean =>
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ended);
