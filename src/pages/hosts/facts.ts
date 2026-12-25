import type { components } from "../../api/schema";
import { fmtElapsed, fmtInt } from "../../lib/format";
import { count } from "../../lib/words";

type S = components["schemas"];
export type Card = S["HostCard"];
export type Group = S["HostGroup"];
export type Fleet = S["Fleet"];

export const enc = encodeURIComponent;
export const hostTo = (c: Card): string => `/nodes/h/${enc(c.id)}`;
export const clusterTo = (name: string): string => `/nodes/c/${enc(name)}`;

/** Memory as a person says it: Mi under a gibibyte, else Gi with one decimal ("154 Mi", "1.8 Gi"). */
export const fmtMi = (mi: number): string => {
  const r = Math.round(mi); // rounded first: 1023.6 is 1.0 Gi, never "1,024 Mi"
  return Math.abs(r) < 1024 ? `${fmtInt(r)} Mi` : `${(r / 1024).toFixed(1)} Gi`;
};

const lower = (n: number): string => count(n).toLowerCase();

/** What deserves a look is what the card flags at warning or critical: the flags are the agent's own judgement, listed worst first. */
// A tone this page does not know (a newer agent) is never "fine": only the two known quiet ones are.
const QUIET = new Set(["", "ok"]);
export const needsLook = (c: Card): boolean => c.flags.some((f) => !QUIET.has(f.tone));

/** Critical about memory, by the fields the flags are made from (never by their text): the kubelet says so, the pods' room or the host's own is under 100 Mi. */
export const memoryHot = (c: Card): boolean =>
  !!c.k8s?.pressure.includes("MemoryPressure") || c.pods?.tone === "critical" || (c.host !== null && c.host.available_mi < 100);

/** The kind of host, in the words the pages use. */
export const roleOf = (c: Card): string => (c.control_plane ? "control plane" : c.k8s ? "worker" : c.cluster ? "host" : "standalone");

/** "dev, control plane", or "standalone". */
export const whereOf = (c: Card): string => (c.cluster ? `${c.cluster}, ${roleOf(c)}` : "standalone");

export const MACHINES = "standalone";
export type Scope = { group: string | null; groups: Group[]; cards: Card[]; machines: Card[] };

/** What `?group=` selects: a cluster by its name, the machines outside any cluster, or everything (also for a name nobody has any more). */
export function scopeOf(fleet: Fleet, group: string | null): Scope {
  const cluster = fleet.clusters.find((g) => g.name === group);
  const machines = !cluster && group === MACHINES;
  const groups = cluster ? [cluster] : machines ? [] : fleet.clusters;
  const standalone = cluster ? [] : fleet.standalone;
  return { group: cluster ? cluster.name : machines ? MACHINES : null, groups, machines: standalone, cards: [...groups.flatMap((g) => g.cards), ...standalone] };
}

/** The ones that need a look first, the critical before the warning; the order the API gave stays within each. */
export function byAttention(cards: Card[]): Card[] {
  const rank = (c: Card) => (c.flags.some((f) => f.tone === "critical") ? 0 : needsLook(c) ? 1 : 2);
  return cards.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);
}

const didNotAnswer = (names: string[]): string => `${names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`} did not answer`;

/** The headline of the fleet: how many need a look, and which cluster was not read. Only what the cards and the groups say. */
export function fleetHeadline(cards: Card[], groups: Group[]): string {
  const n = cards.length;
  const look = cards.filter(needsLook).length;
  const silent = groups.filter((g) => !g.reachable).map((g) => g.name);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const main = n === 0 ? "No host is known yet"
    : look === 0 ? (n === 1 ? "The one host is fine" : n === 2 ? "Both hosts are fine" : `All ${lower(n)} hosts are fine`)
    : look === 1 ? "One host needs a look"
    : look === n ? `All ${lower(n)} hosts need a look`
    : `${cap(lower(look))} of ${lower(n)} hosts need a look`;
  return silent.length ? `${main}, ${look === 0 && n > 0 ? "but" : "and"} ${didNotAnswer(silent)}` : main;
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

/** What Kubernetes says of a node, in words: "Ready", "MemoryPressure", "Ready, closed for new pods", "not ready". */
export function k8sWords(c: Card, listed: boolean): string {
  if (!c.k8s) return listed ? "Kubernetes does not list it" : "not read";
  const { ready, pressure, cordoned } = c.k8s;
  const base = ready === "True" ? (pressure.length ? pressure : ["Ready"]) : [ready === null ? "readiness not known" : ready === "False" || ready === "Unknown" ? "not ready" : `not ready (${ready})`, ...pressure];
  return [...base, ...(cordoned ? ["closed for new pods"] : [])].join(", ");
}
