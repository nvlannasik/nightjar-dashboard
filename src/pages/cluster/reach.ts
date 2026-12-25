import { hostHref } from "../../lib/safeHref";
import type { Ns, Wl } from "../../lib/cluster";

type Service = Ns["services"][number];
const addressOf = (h: string): string => (h === "*" ? "any host" : h);
const ports = (s: Service): string => s.ports.join(", ") || "no port";
const rawHostsOf = (ns: Ns, svc: string): string[] => [...new Set(ns.ingresses.flatMap((i) => i.backends.filter((b) => b.service === svc).map((b) => b.host)))];
const hostsOf = (ns: Ns, svc: string): string[] => rawHostsOf(ns, svc).map(addressOf);
export type Line = { text: string; href?: string };

/** Where a workload is reached, one line each: the addresses that lead to a Service that serves it, then those Services with their ports. Only what the inventory states. */
export function reachedAt(ns: Ns, w: Wl): Line[] {
  const serving = ns.services.filter((s) => s.serves.includes(w.name));
  // an address is the link the map's card is (the same test), so that a keyboard can open it
  const at = [...new Set(serving.flatMap((s) => rawHostsOf(ns, s.name)))].map((h): Line => ({ text: addressOf(h), ...(hostHref(h) ? { href: hostHref(h)! } : {}) }));
  return [...at, ...serving.map((s): Line => ({ text: `Service ${s.name}, ${ports(s)}` }))];
}

/** What the sentence under a map that did not load points at: the table, or (no workload) the line of Services. */
export const saysTheSame = (ns: Ns): string => (ns.workloads.length > 0 ? "The table below says the same." : "The line below says the same.");

/** The Services that serve no workload of this namespace, with their ports and the addresses that lead to them. */
export function bareServices(ns: Ns): string[] {
  const names = new Set(ns.workloads.map((w) => w.name));
  return ns.services.filter((s) => !s.serves.some((n) => names.has(n))).map((s) => {
    const at = hostsOf(ns, s.name);
    return `${s.name} (${ports(s)}${at.length ? `, reached at ${at.join(", ")}` : ""})`;
  });
}
