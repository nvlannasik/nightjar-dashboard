import { Line, Lines } from "../../ui/rows";
import { Meter } from "../../ui/meter";
import { Section } from "../../ui/page";
import { fmtMi, memoryHot, type Card } from "./facts";

type Sized = { key: string; name: string; sub?: string; mi: number };
const LINES = 8;

function Bars({ items, scale, hot }: { items: Sized[]; scale: number; hot: boolean }) {
  return (
    <Lines>
      {items.map((p, i) => (
        <Line key={p.key} title={<span translate="no">{p.name}</span>} sub={p.sub ? <span translate="no">{p.sub}</span> : undefined} w={200}
          fill={<Meter parts={[{ fill: hot && i === 0 ? "hot" : "calm", pct: (p.mi / scale) * 100 }]} />} end={fmtMi(p.mi)} />
      ))}
    </Lines>
  );
}

/** The processes that hold the most, then the services by unit, all on one scale: the biggest bar is the biggest figure of the two lists. */
export function Usage({ c }: { c: Card }) {
  const h = c.host;
  if (!h) return null;
  const procs: Sized[] = [...h.processes].sort((a, b) => b.mi - a.mi).slice(0, LINES).map((p) => ({ key: `${p.pid}/${p.name}`, name: p.name, sub: p.where, mi: p.mi }));
  const units: Sized[] = [...h.services].sort((a, b) => b.mi - a.mi).slice(0, LINES).map((s) => ({ key: s.unit, name: s.unit, mi: s.mi }));
  const scale = Math.max(1, ...procs.map((p) => p.mi), ...units.map((u) => u.mi));
  const hot = memoryHot(c);
  return (
    <Section title="What uses the memory" note="outside and inside pods, to one scale">
      {procs.length > 0 ? <Bars items={procs} scale={scale} hot={hot} /> : <p className="nj-muted">No process was reported.</p>}
      {units.length > 0 && (
        <>
          <p className="nj-muted nj-small nj-group">By service</p>
          <Bars items={units} scale={scale} hot={false} />
        </>
      )}
    </Section>
  );
}
