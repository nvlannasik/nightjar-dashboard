import type { Declared, Git, Ns, Wl } from "../pages/cluster/facts";
import { declared, readyWords, stateOf } from "../pages/cluster/facts";
import { safeHref } from "../lib/safeHref";

export type Lane = "host" | "service" | "workload" | "declared";
export type Link = { anchor: string } | { href: string } | null;
/** `warn`: short of pods, or not what Git says (the thick border); `off`: made by hand (dashed); `hatch`: wants pods and nobody counted them. */
export type ClusterNode = { id: string; lane: Lane; row: number; title: string; sub: string; tone: "warn" | "off" | "hatch" | null; link: Link };
export type ClusterEdge = { id: string; source: string; target: string; off: boolean };
export type ClusterGraph = { nodes: ClusterNode[]; edges: ClusterEdge[] };

/** The id of a workload's row in the table, and of its card on the map: a Deployment and a StatefulSet may share a name. */
export const wlKey = (w: Wl): string => `${w.kind}/${w.name}`;
export const rowId = (w: Wl): string => `w-${w.kind}-${w.name}`;

// A card is a link to a web address only for a plain host name: "*", a wildcard or anything with a scheme in it is shown as text.
const hrefOf = (host: string): string | null => (/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(host) ? safeHref(`https://${host}`) : null);

const DECLARED: Record<Declared["kind"], { title: string; sub: (d: Declared) => string }> = {
  git: { title: "Git", sub: (d) => (d.kind === "git" && d.says ? "drifted" : "in step") },
  "by-hand": { title: "by hand", sub: () => "not in Git" },
  "not-found": { title: "Git", sub: () => "not found" },
  "not-read": { title: "Git", sub: () => "not read" },
  reading: { title: "Git", sub: () => "reading" },
  kustomization: { title: "Kustomization", sub: (d) => (d.kind === "kustomization" ? d.by : "") },
  helm: { title: "Helm", sub: () => "no Flux" },
};

/**
 * One namespace as lanes: the address it is reached at, the Service, what runs, and where it is declared. Every edge is a relation
 * the API states (an Ingress backend, the workloads a Service serves, what owns a workload), never one read off a name. A workload
 * stands on its own row; a Service stands on the row of the first workload it serves, and an address on the row of its first Service.
 */
export function buildClusterGraph(ns: Ns, git: Git): ClusterGraph {
  const nodes: ClusterNode[] = [];
  const edges: ClusterEdge[] = [];
  const edge = (source: string, target: string, off = false) => edges.push({ id: `${source}>${target}`, source, target, off });
  const services = new Map(ns.services.map((s) => [s.name, s]));
  const hostsOf = (svc: string): string[] => [...new Set(ns.ingresses.flatMap((i) => i.backends.filter((b) => b.service === svc).map((b) => b.host)))];
  const ingressOf = (host: string): string => ns.ingresses.find((i) => i.backends.some((b) => b.host === host))?.name ?? "";
  const placed = new Set<string>();
  let row = 0;

  const putService = (name: string, at: number) => {
    const s = services.get(name)!;
    placed.add(`svc/${name}`);
    nodes.push({ id: `svc/${name}`, lane: "service", row: at, title: s.name, sub: s.ports.join(", ") || "no port", tone: null, link: null });
  };
  const putHosts = (svc: string, from: number): number => {
    let at = from;
    for (const h of hostsOf(svc)) {
      const id = `host/${h}`;
      if (!placed.has(id)) {
        placed.add(id);
        const href = hrefOf(h);
        nodes.push({ id, lane: "host", row: at++, title: h === "*" ? "any host" : h, sub: ingressOf(h), tone: null, link: href ? { href } : null });
      }
      edge(id, `svc/${svc}`);
    }
    return at;
  };

  for (const w of ns.workloads) {
    const id = `wl/${wlKey(w)}`;
    const serving = ns.services.filter((s) => s.serves.includes(w.name));
    let ends = row;
    const fresh = serving.filter((s) => !placed.has(`svc/${s.name}`));
    fresh.forEach((s, i) => { putService(s.name, row + i); ends = Math.max(ends, putHosts(s.name, row + i), row + i + 1); });
    for (const s of serving) edge(`svc/${s.name}`, id);
    nodes.push({ id, lane: "workload", row, title: w.name, sub: readyWords(w).text, tone: stateOf(w) === "short" ? "warn" : stateOf(w) === "uncounted" ? "hatch" : null, link: { anchor: rowId(w) } });
    const d = declared(w, ns.name, git);
    const words = DECLARED[d.kind];
    nodes.push({ id: `decl/${wlKey(w)}`, lane: "declared", row, title: words.title, sub: words.sub(d), tone: d.kind === "by-hand" ? "off" : d.kind === "git" && d.says ? "warn" : null, link: { anchor: rowId(w) } });
    edge(id, `decl/${wlKey(w)}`, d.kind === "by-hand");
    row = Math.max(ends, row + 1);
  }
  for (const s of ns.services) {
    if (placed.has(`svc/${s.name}`)) continue;
    putService(s.name, row);
    row = Math.max(putHosts(s.name, row), row + 1);
  }
  return { nodes, edges };
}
