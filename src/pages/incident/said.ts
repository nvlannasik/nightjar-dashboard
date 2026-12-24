import type { components } from "../../api/schema";
import { closing, lapsed, waitsFor } from "./way";

type D = components["schemas"]["IncidentDetail"];
type R = D["remediations"][number];

export const EXPIRED = "The approval window has passed. Nothing ran.";
export const PASSED = "The approval window has passed. Reading the incident again.";
export const RESOLVED = "The incident is resolved. Nothing was sent.";
export const DECIDED = "This was decided already.";
export const NOT_TAKEN = "It was not taken.";
export const SENT = "Your decision was sent. Reading the incident again.";
export const NOT_KNOWN = "It is not known whether your decision was taken. Reading the incident again.";
export const UNKNOWN = "It is not known whether this was taken. Reading the incident again.";

/** What the dialog says about a decision that is over, or null while it is still open to be made. `final`: nothing more can be sent from it. */
export type Said = { text: string; final: boolean };

/**
 * What can be said about the fix `r` from what the page has read of it. `unknown`: the call was sent and its answer was
 * lost; until a read made after that, nothing is claimed about whether it ran. `me`: the reader's dashboard account, whose
 * decision is stored as `dashboard:<username>`. A lapsed proposal (the agent closed it) was decided by nobody.
 */
export function saidOf(d: D, r: R | undefined, now: Date, kind: "approve" | "reject", me: string | undefined, unknown: { read: boolean } | null): Said | null {
  const mine = !!r?.approved_by && r.approved_by.id === `dashboard:${me}`;
  if (unknown && !unknown.read) return { text: UNKNOWN, final: false };
  if (!r) return { text: EXPIRED, final: true };
  if (r.status === "proposed" && waitsFor(d, r, now)) return unknown ? { text: NOT_TAKEN, final: false } : null;
  // The window's end by the browser's clock is not proof: only the agent's word (lapsed) or a read after it (stage no longer needs_you) is.
  if (r.status === "proposed" && d.resolved_at) return { text: unknown ? "The incident is resolved. Your decision was not taken." : RESOLVED, final: true };
  if (r.status === "proposed" && closing(d, r, now)) return { text: PASSED, final: true };
  if (r.status === "proposed" || lapsed(r)) return { text: EXPIRED, final: true };
  if (unknown && mine) return { text: kind === "approve" ? (r?.status === "executing" ? "It was taken: the fix is running." : "It was taken.") : "It was taken: the fix was rejected.", final: true };
  return { text: DECIDED, final: true };
}
