import type { CSSProperties, ReactNode } from "react";

type Tone = "twilight" | "leaf";
type Fact = { name: string; value: string; change?: ReactNode; way?: "better" | "worse"; line?: (number | null)[]; tone?: Tone };

const W = 100;
const H = 34;
const PAD = 3;
const n2 = (n: number) => String(+n.toFixed(2));

// A null breaks the line; a run of points is one piece. A flat line stands in the middle.
function pieces(line: (number | null)[]) {
  const values = line.filter((v): v is number => v !== null);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const y = (v: number) => (hi === lo ? H / 2 : H - PAD - ((v - lo) / (hi - lo)) * (H - 2 * PAD));
  const runs: Pt[][] = [[]];
  line.forEach((v, i) => {
    if (v === null) runs.push([]);
    else runs.at(-1)!.push({ x: (i / (line.length - 1)) * W, y: y(v) });
  });
  return runs.filter((r) => r.length > 0);
}

type Pt = { x: number; y: number };
const to = (r: Pt[]) => r.map((p) => `L${n2(p.x)} ${n2(p.y)}`).join(" ");
// A lone point is drawn as a zero-length stroke: the round cap makes it a dot.
const through = (r: Pt[]) => to(r.length === 1 ? r : r.slice(1));

/** The shape of the last days in a fact, under it and for the eye only: the number beside it is what is read. */
export function Spark({ line, tone = "twilight" }: { line: (number | null)[]; tone?: Tone }) {
  if (line.filter((v) => v !== null).length < 2) return null;
  const runs = pieces(line);
  const d = runs.map((r) => `M${n2(r[0]!.x)} ${n2(r[0]!.y)} ${through(r)}`).join(" ");
  const area = runs.filter((r) => r.length > 1).map((r) => `M${n2(r[0]!.x)} ${H} ${to(r)} L${n2(r.at(-1)!.x)} ${H}Z`).join(" ");
  const last = line.at(-1) === null ? null : runs.at(-1)!.at(-1)!;
  return (
    <span className="nj-spark" data-tone={tone} aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" height={H}>
        {area && <path d={area} fill="currentColor" opacity=".1" />}
        <path d={d} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {last && <i style={{ top: `${n2(last.y - 3.5)}px` }} />}
    </span>
  );
}

/** Four figures in a row, each with how it changed and its line. A fact with no base says "—" and `change` says why. */
export function FactStrip({ facts }: { facts: Fact[] }) {
  return (
    <dl className="nj-strip nj-ruled">
      {facts.map((f) => (
        <div key={f.name}>
          <dt>{f.name}</dt>
          <dd><b>{f.value || "—"}</b>{f.change && <small data-way={f.way}>{f.change}</small>}</dd>
          {f.line && <Spark line={f.line} tone={f.tone} />}
        </div>
      ))}
    </dl>
  );
}

/** Names and figures one under the other, each with what it counts. */
export const Facts = ({ facts }: { facts: { name: string; value: ReactNode; note?: ReactNode }[] }) => (
  <dl className="nj-facts">
    {facts.map((f) => <div key={f.name}><dt>{f.name}</dt><dd><b>{f.value}</b>{f.note && <small>{f.note}</small>}</dd></div>)}
  </dl>
);

/** A mark as wide as `value` is of `of` (never under 2%), with the number behind it. The caller leaves room for the number in `of`. */
export function Bar({ of, value }: { of: number; value: number }) {
  if (!Number.isFinite(value)) return <span className="nj-num nj-medium">—</span>;
  const pct = of > 0 ? Math.min(100, Math.max(2, (value / of) * 100)) : 2;
  return (
    <>
      <span className="nj-bar-mark" style={{ width: `${n2(pct)}%` } as CSSProperties} />
      <span className="nj-num nj-medium">{value}</span>
    </>
  );
}
