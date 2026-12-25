import type { components } from "../api/schema";
import { fmtInt } from "./format";

type Card = components["schemas"]["HostCard"];

export const enc = encodeURIComponent;

/** Memory as a person says it: Mi under a gibibyte, else Gi with one decimal ("154 Mi", "1.8 Gi"). */
export const fmtMi = (mi: number): string => {
  const r = Math.round(mi); // rounded first: 1023.6 is 1.0 Gi, never "1,024 Mi"
  return Math.abs(r) < 1024 ? `${fmtInt(r)} Mi` : `${(r / 1024).toFixed(1)} Gi`;
};

// A tone this page does not know (a newer agent) is never "fine": only the two known quiet ones are.
const QUIET = new Set(["", "ok"]);
/** What the card flags at warning or critical: the flags are the agent's own judgement, listed worst first. */
export const needsLook = (c: Card): boolean => c.flags.some((f) => !QUIET.has(f.tone));

/** What of a host was not read: the agent leaves a flag out for what it could not read, so no flag is not "fine". */
/** A flag of the agent that already says why there is no report. */
export const saysNoReport = (c: Card): boolean => c.flags.some((f) => f.text === "no devops-vm-agent reports here" || /^agent v\S+ sends no snapshot$/.test(f.text));
export const notANode = (c: Card): boolean => c.flags.some((f) => f.text === "not a node of this cluster");
export const missing = (c: Card): string[] => [
  ...(c.host ? [] : ["no report"]),
  // Kubernetes answered and does not list it: that is read, and the flag says it
  ...(c.cluster && !c.k8s && !notANode(c) ? ["Kubernetes was not read"] : []),
  ...(c.cluster && c.k8s && !c.pods ? ["What its pods use was not read"] : []),
];

export type Standing = "look" | "fine" | "unread";
/** One answer for every page: `fine` only when both halves were read (its report, and its Kubernetes half when it belongs to a cluster). */
export const standing = (c: Card): Standing => (needsLook(c) ? "look" : missing(c).length ? "unread" : "fine");
