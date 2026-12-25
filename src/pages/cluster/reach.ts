import type { Ns, Wl } from "../../lib/cluster";

type Service = Ns["services"][number];
const addressOf = (h: string): string => (h === "*" ? "any host" : h);
const ports = (s: Service): string => s.ports.join(", ") || "no port";
const hostsOf = (ns: Ns, svc: string): string[] => [...new Set(ns.ingresses.flatMap((i) => i.backends.filter((b) => b.service === svc).map((b) => addressOf(b.host))))];

/** Where a workload is reached, one line each: the addresses that lead to a Service that serves it, then those Services with their ports. Only what the inventory states. */
export function reachedAt(ns: Ns, w: Wl): string[] {
  const serving = ns.services.filter((s) => s.serves.includes(w.name));
  return [...new Set(serving.flatMap((s) => hostsOf(ns, s.name))), ...serving.map((s) => `Service ${s.name}, ${ports(s)}`)];
}

/** The Services that serve no workload of this namespace, with their ports and the addresses that lead to them. */
export function bareServices(ns: Ns): string[] {
  const names = new Set(ns.workloads.map((w) => w.name));
  return ns.services.filter((s) => !s.serves.some((n) => names.has(n))).map((s) => {
    const at = hostsOf(ns, s.name);
    return `${s.name} (${ports(s)}${at.length ? `, reached at ${at.join(", ")}` : ""})`;
  });
}
