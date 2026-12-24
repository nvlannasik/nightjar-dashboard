import { createContext, useState } from "react";
import type { components } from "../../api/schema";

type D = components["schemas"]["IncidentDetail"];
/** True while the page awaits the last fix's check (its 30 s): the way and the list of fixes say so as the block does. */
export const CheckAwaited = createContext(false);
export const UNCHECKED_FOR_MS = 30_000;
const RECENT_MS = 5 * 60_000;

/**
 * Between the end of a write and the insert of its check the stage is `no_fix`: for 30 s after the page first saw the last
 * fix `succeeded` with no check (and only when it ran a moment ago) it says the check is awaited, and reads often.
 * `seen` is when; `observe` says whether the window is open for `d`.
 */
export function useUnchecked() {
  const [seen, setSeen] = useState<{ id: number; at: number } | null>(null);
  function observe(d: D | undefined, now: Date): boolean {
    const last = d?.remediations.at(-1);
    const ran = last?.executed_at ? Date.parse(last.executed_at) : NaN;
    const bare = !!d && !d.resolved_at && last?.status === "succeeded" && !last.check && ran > now.getTime() - RECENT_MS;
    if (!bare || !last) return false;
    if (seen?.id !== last.id) setSeen({ id: last.id, at: Date.now() });
    return seen?.id === last.id && Date.now() - seen.at < UNCHECKED_FOR_MS;
  }
  const fresh = () => seen !== null && Date.now() - seen.at < UNCHECKED_FOR_MS;
  return { fresh, observe, until: seen ? new Date(seen.at + UNCHECKED_FOR_MS).toISOString() : null };
}
