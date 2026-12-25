import { Link } from "react-router";
import { fmtElapsed } from "../../lib/format";
import { FILL_CLASS, Meter, type Fill } from "../../ui/meter";
import { fmtMi, hostTo, type Card, type Group } from "./facts";

type Part = { key: string; label: string; mi: number };
type Kind = { id: string; fill: Fill; label: string };

// The colours of the design, fixed: a part keeps its colour on every bar and on every page. Runtime and the rest of the system are one: "System".
const KNOWN: Record<string, Kind> = {
  apiserver: { id: "api", fill: "c1", label: "API server" }, controller: { id: "controller", fill: "c2", label: "Controller manager" },
  etcd: { id: "etcd", fill: "c5", label: "etcd" }, pods: { id: "pods", fill: "c4", label: "Other pods" },
  runtime: { id: "system", fill: "c3", label: "System" }, os: { id: "system", fill: "c3", label: "System" }, free: { id: "free", fill: "free", label: "Free" },
};
// k3s is the API server, the controller manager and the kubelet in one process: it takes the colour of the first, and the name k3s (the agent's long label is in no legend).
const kindOf = (p: Part): Kind => (p.key === "k3s" ? { id: "k3s", fill: "c1", label: "k3s" } : KNOWN[p.key] ?? { id: `?${p.key}`, fill: "c0", label: p.label });

type Segment = Kind & { mi: number };
/** The parts of one bar, in the API's order, the parts of one colour joined. */
export function segmentsOf(parts: Part[]): Segment[] {
  const out: Segment[] = [];
  for (const p of parts) {
    const k = kindOf(p);
    const at = out.find((s) => s.id === k.id);
    if (at) at.mi += p.mi;
    else out.push({ ...k, mi: p.mi });
  }
  return out;
}

const LEASE_WORDS: Record<string, string> = { "controller-manager": "controller manager", scheduler: "scheduler", "API VIP": "API address" };
/** A lease as the cluster page says it; the card says "controller-manager leader" and "API VIP (kube-vip)" for the same ones. */
export const leaseWord = (label: string): string => LEASE_WORDS[label] ?? LEASE_WORDS[label.replace(/ leader$| \(.*\)$/, "")] ?? label;

/** One bar for each control plane host, all drawn to one scale: a host with twice the memory has a bar twice as long. */
export function Budget({ g, planes }: { g: Group; planes: Card[] }) {
  const most = Math.max(1, ...planes.map((c) => c.budget?.total_mi ?? 0));
  const seen = new Map<string, Kind>();
  return (
    <div className="nj-budget">
      {planes.map((c) => {
        const b = c.budget;
        const holds = g.holders.filter((h) => h.node === c.name).map((h) => leaseWord(h.label)).join(", ");
        const segs = b ? segmentsOf(b.parts) : [];
        segs.forEach((s) => seen.set(s.id, s));
        return (
          <div key={c.id}>
            <div className="nj-actions">
              <span><Link className="nj-strong nj-bare" to={hostTo(c)} translate="no">{c.name}</Link> {holds && <span className="nj-muted">{holds}</span>}</span>
              <span className="nj-num nj-dim">
                {b && c.host ? `${fmtMi(c.host.available_mi)} free of ${fmtMi(b.total_mi)}${c.host.stale ? `, as it was ${fmtElapsed(c.host.age_seconds * 1000)} ago` : ""}` : <span className="nj-muted">{c.host ? "its pods were not read" : "no report"}</span>}
              </span>
            </div>
            {b && (
              <>
                <div style={{ width: `${(b.total_mi / most) * 100}%` }} data-stale={c.host?.stale ? "" : undefined}><Meter xl parts={segs.map((s) => ({ fill: s.fill, pct: (s.mi / Math.max(1, b.total_mi)) * 100 }))} /></div>
                <p className="nj-muted nj-small">{segs.map((s) => `${s.label} ${fmtMi(s.mi)}`).join(", ")}; its pods may use {fmtMi(b.allocatable_mi)}.</p>
              </>
            )}
          </div>
        );
      })}
      <ul className="nj-legend">
        {[...seen.values()].map((k) => <li key={k.id}><i className={FILL_CLASS[k.fill]} />{k.label}</li>)}
      </ul>
    </div>
  );
}
