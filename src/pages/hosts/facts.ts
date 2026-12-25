import type { components } from "../../api/schema";
import { fmtElapsed } from "../../lib/format";
import { enc, fmtMi, missing, needsLook, notANode, standing } from "../../lib/hosts";
import { andList, cap, count } from "../../lib/words";

export { enc, fmtMi, missing, needsLook, standing };

type S = components["schemas"];
export type Card = S["HostCard"];
export type Group = S["HostGroup"];
export type Fleet = S["Fleet"];

export const hostTo = (c: Card): string => `/nodes/h/${enc(c.id)}`;
export const clusterTo = (name: string): string => `/nodes/c/${enc(name)}`;

const lower = (n: number): string => count(n).toLowerCase();

/** Critical about memory, by the fields the flags are made from (never by their text): the kubelet says so, the pods' room or the host's own is under 100 Mi. */
export const memoryHot = (c: Card): boolean =>
  !!c.k8s?.pressure.includes("MemoryPressure") || c.pods?.tone === "critical" || (c.host !== null && c.host.available_mi < 100);

/** The kind of host, in the words the pages use. */
export const roleOf = (c: Card): string => (c.control_plane ? "control plane" : c.k8s ? "worker" : c.cluster ? "host" : "standalone");

/** "dev, control plane", or "standalone". */
export const whereOf = (c: Card): string => (c.cluster ? `${c.cluster}, ${roleOf(c)}` : "standalone");

export const MACHINES = "standalone";
export type Scope = { group: string | null; groups: Group[]; cards: Card[] };

/** What `?group=` selects: a cluster by its name, the machines outside any cluster, or everything (also for a name nobody has any more). */
export function scopeOf(fleet: Fleet, group: string | null): Scope {
  const cluster = fleet.clusters.find((g) => g.name === group);
  const machines = !cluster && group === MACHINES;
  const groups = cluster ? [cluster] : machines ? [] : fleet.clusters;
  const standalone = cluster ? [] : fleet.standalone;
  return { group: cluster ? cluster.name : machines ? MACHINES : null, groups, cards: [...groups.flatMap((g) => g.cards), ...standalone] };
}

/** The ones that need a look first, the critical before the warning, then those not fully read; the order the API gave stays within each. */
export function byAttention(cards: Card[]): Card[] {
  const rank = (c: Card) => (c.flags.some((f) => f.tone === "critical") ? 0 : ({ look: 1, unread: 2, fine: 3 })[standing(c)]);
  return cards.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);
}

/** A group the agent has no registry entry for was never asked: it did not fail to answer. */
export const notAsked = (g: Group): boolean => !g.reachable && !!g.note?.startsWith("not in the agent's cluster registry");

/** "dev did not answer", "the agent has no connection to stg", or both. */
export function silentWords(groups: Group[]): string {
  const [no, asked] = [groups.filter(notAsked).map((g) => g.name), groups.filter((g) => !g.reachable && !notAsked(g)).map((g) => g.name)];
  return [asked.length ? `${andList(asked)} did not answer` : "", no.length ? `the agent has no connection to ${andList(no)}` : ""].filter(Boolean).join(" and ");
}

/** What the agent said about a group it could not read, as the agent's own words. */
export const reasonWords = (g: Group): string => (g.note ? `The agent's reason: ${g.note}.` : "No reason was given.");

/** The headline of the fleet: how many need a look, how many were not fully read, and which cluster did not answer. Only what the cards and the groups say. */
export function fleetHeadline(cards: Card[], groups: Group[]): string {
  const n = cards.length;
  const look = cards.filter((c) => standing(c) === "look").length;
  const unread = cards.filter((c) => standing(c) === "unread").length;
  const silent = silentWords(groups);
  if (n === 0) return silent ? `No host is known yet, and ${silent}` : "No host is known yet";
  const read = unread > 0 ? `${lower(unread)} ${unread === 1 ? "was" : "were"} not fully read` : "";
  if (look === 0 && unread === 0) {
    const fine = n === 1 ? "The one host is fine" : n === 2 ? "Both hosts are fine" : `All ${lower(n)} hosts are fine`;
    return silent ? `${fine}, but ${silent}` : fine;
  }
  if (look === 0) return `No host is known to need a look${silent ? `: ${silent}` : `, ${read}`}`;
  const main = unread > 0 ? `${cap(lower(look))} of ${lower(n)} hosts ${look === 1 ? "needs" : "need"} a look, ${read}`
    : look === 1 ? "One host needs a look" : look === n ? `All ${lower(n)} hosts need a look` : `${cap(lower(look))} of ${lower(n)} hosts need a look`;
  return silent ? `${main}, and ${silent}` : main;
}

/** How big one block of the fleet's picture is: 256 Mi, doubled until the largest host has at most 40 blocks. */
export function blockMi(totals: number[]): number {
  const most = Math.max(0, ...totals);
  let mi = 256;
  while (Math.round(most / mi) > 40) mi *= 2;
  return mi;
}

/** The lines the API could not read that no panel of an unreachable cluster already says. */
export function otherUnread(unread: string[], groups: Group[]): string[] {
  const said = new Set(groups.filter((g) => !g.reachable && g.note).map((g) => `${g.name}: ${g.note}`));
  return unread.filter((u) => !said.has(u));
}

// The flags are the agent's own words; the ones this page knows are said the way the page speaks, the others as they came.
const FLAGS: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^MemoryPressure$/, () => "Kubernetes reports MemoryPressure."],
  [/^(DiskPressure|PIDPressure)$/, (m) => `Kubernetes reports ${m[1]}.`],
  [/^pods (-?\d+)Mi from allocatable$/, (m) => `Its pods leave ${fmtMi(Number(m[1]))}, and the kubelet asks for 100 Mi.`],
  [/^root disk (\d+)%$/, (m) => `The root disk is ${m[1]}% full.`],
  [/^(-?\d+)Mi available on the host$/, (m) => `${fmtMi(Number(m[1]))} is left on the host.`],
  [/^cordoned$/, () => "Closed for new pods."],
  [/^no devops-vm-agent reports here$/, () => "No host agent reports from it."],
  [/^agent v(\S+) sends no snapshot$/, (m) => `Its host agent (version ${m[1]}) sends no snapshot.`],
  [/^snapshot (\d+)s old$/, (m) => `Its last report is ${fmtElapsed(Number(m[1]) * 1000)} old.`],
  [/^last restart (failed|refused)$/, (m) => `Its last restart was ${m[1]}.`],
  [/^not a node of this cluster$/, () => "Kubernetes does not list it as a node of this cluster."],
  [/^Ready: (.*)$/, (m) => `Kubernetes says it is not ready (${m[1]}).`],
];
export const flagWords = (text: string): string => {
  for (const [re, say] of FLAGS) {
    const m = re.exec(text);
    if (m) return say(m);
  }
  return text;
};

/** The agent's own flag for "no host agent reports from it": the one case in which "never reported" is a fact and not a gap in what was read. */
export const noAgentFlag = (c: Card): boolean => c.flags.some((f) => f.text === "no devops-vm-agent reports here");

/** Why a host needs a look, in words, worst first, then what of it was not read: the same lines on the fleet's table and on the host's own page. */
export function reasonsOf(c: Card): string[] {
  // A flag already says why there is no report; what else was not read is said after the flags.
  const gaps = missing(c).filter((g) => c.flags.length === 0 || g !== "no report");
  return [...c.flags.map((f) => flagWords(f.text)), ...gaps.map((g) => `${cap(g)}.`)];
}

/** What Kubernetes says of a node, in words: "Ready", "MemoryPressure", "Ready, closed for new pods", "not ready". */
export function k8sWords(c: Card, listed: boolean): string {
  if (!c.k8s) return listed ? "Kubernetes does not list it" : "not read";
  const { ready, pressure, cordoned } = c.k8s;
  const base = ready === "True" ? (pressure.length ? pressure : ["Ready"]) : [ready === null ? "readiness not known" : ready === "False" || ready === "Unknown" ? "not ready" : `not ready (${ready})`, ...pressure];
  return [...base, ...(cordoned ? ["closed for new pods"] : [])].join(", ");
}
