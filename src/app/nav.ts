import type { Role } from "../api/client";
import type { IconName } from "../ui/icon";
import { atLeast } from "../auth/roles";

export type Dest = { to: string; label: string; icon: IconName };
export type Group = { label: string; min: Role; items: Dest[] };

// Every destination, once. The rail, the tabs, More, the finder and the pages that say no all read this;
// a group that comes later is one entry here and nothing else.
export const NAV: Group[] = [
  { label: "Monitor", min: "read_only", items: [
    { to: "/", label: "Overview", icon: "overview" },
    { to: "/incidents", label: "Incidents", icon: "incidents" },
    { to: "/postmortems", label: "Postmortems", icon: "postmortems" },
    { to: "/digests", label: "Digests", icon: "digests" },
  ] },
  { label: "Infrastructure", min: "read_only", items: [
    { to: "/nodes", label: "Hosts", icon: "hosts" },
    { to: "/topology", label: "Topology", icon: "topology" },
    { to: "/cluster", label: "Cluster", icon: "cluster" },
  ] },
  { label: "Agent", min: "developer", items: [
    { to: "/memory", label: "Alert memory", icon: "memory" },
    { to: "/memory/threads", label: "Conversations", icon: "conversations" },
    { to: "/context", label: "Context", icon: "context" },
    { to: "/harness", label: "Harness", icon: "harness" },
    { to: "/bench", label: "Benchmark", icon: "benchmark" },
  ] },
  { label: "Admin", min: "admin", items: [{ to: "/people", label: "People", icon: "people" }, { to: "/users", label: "Users", icon: "users" }] },
];

/** What the phone's bottom bar shows, in order (More comes after them). */
export const TABS: string[] = ["/", "/incidents", "/nodes"];

/** The groups a role may open (the API is the check; this only hides what would be refused). */
export const groupsFor = (role: Role): Group[] => NAV.filter((g) => g.items.length > 0 && atLeast(role, g.min));

const all = () => NAV.flatMap((g) => g.items.map((d) => ({ ...d, min: g.min })));

// A draft lives under /incidents/:id but belongs to Postmortems.
const DRAFT = /^\/incidents\/[^/]+\/postmortem(\/|$)/;
// The rules the agent starts with are read from Context.
const RULES = /^\/prompt\/?$/;

/** The destination an address belongs to, or null (the account, More, a page that does not exist). */
export function destOf(path: string): (Dest & { min: Role }) | null {
  if (DRAFT.test(path)) return all().find((d) => d.to === "/postmortems") ?? null;
  if (RULES.test(path)) return all().find((d) => d.to === "/context") ?? null;
  // The longest address wins: /memory/threads is Conversations, not a page of /memory.
  const own = all().filter((d) => (d.to === "/" ? path === "/" : path === d.to || path.startsWith(`${d.to}/`)));
  return own.sort((a, b) => b.to.length - a.to.length)[0] ?? null;
}

/** The tab an address is under: its own, else More. */
export const tabOf = (path: string): string => {
  const to = destOf(path)?.to;
  return to && TABS.includes(to) ? to : "/more";
};
