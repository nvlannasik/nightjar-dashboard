import { useId, useState, type KeyboardEvent } from "react";

export type WeekPoint = { value: number | null; read: string };
const GAP_WORDS_FROM = 4;

const pct = (n: number) => `${+n.toFixed(2)}`;
type Run = { from: number; to: number };

/** The runs of equal kind: `null` points as gaps, the others as pieces of the line. */
function runs(points: WeekPoint[], gap: boolean): Run[] {
  const out: Run[] = [];
  points.forEach((p, i) => {
    if ((p.value === null) !== gap) return;
    const last = out.at(-1);
    if (last && last.to === i - 1) last.to = i;
    else out.push({ from: i, to: i });
  });
  return out;
}

/**
 * The week of a host: the lowest of each six hours as a line over a filled ground, a gap where nothing was reported
 * (with "no report" in it when it is wide enough), the newest point as a dot, and `mark` as a dotted line. One tab
 * stop: the arrow keys read it point by point, and `reading` is said as the point changes. The picture is for the eye;
 * the same numbers are a table for a screen reader (`table`).
 */
export function Week({ points, label, mark, table }: {
  points: WeekPoint[]; label: string; mark?: { value: number; text: string }; table: { caption: string; head: [string, string]; rows: [string, string][] };
}) {
  const id = useId();
  const [at, setAt] = useState<number | null>(null);
  const n = points.length;
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  const top = Math.max(1, ...values, mark?.value ?? 0) * 1.1;
  const x = (i: number) => (n < 2 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - (v / top) * 100;
  const pieces = runs(points, false);
  // A lone point has no line to draw: a zero-length piece with a round cap is a dot (a bare moveto is not stroked by any browser).
  const line = pieces.map((r) => points.slice(r.from, r.to + 1).map((p, k) => `${k === 0 ? "M" : "L"}${pct(x(r.from + k))} ${pct(y(p.value!))}`).join(" ") + (r.from === r.to ? ` L${pct(x(r.from))} ${pct(y(points[r.from]!.value!))}` : "")).join(" ");
  const ground = pieces.filter((r) => r.to > r.from).map((r) => `M${pct(x(r.from))} 100 ${points.slice(r.from, r.to + 1).map((p, k) => `L${pct(x(r.from + k))} ${pct(y(p.value!))}`).join(" ")} L${pct(x(r.to))} 100Z`).join(" ");
  const cell = 100 / Math.max(1, n - 1);
  const gaps = runs(points, true).map((r) => ({ ...r, a: Math.max(0, x(r.from) - cell / 2), b: Math.min(100, x(r.to) + cell / 2) }));
  const newest = points.at(-1)?.value ?? null;

  function move(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? Math.max(0, (at ?? n - 1) - 1) : e.key === "ArrowRight" || e.key === "ArrowUp" ? Math.min(n - 1, (at ?? n - 1) + 1) : null;
    if (to === null) return;
    e.preventDefault();
    setAt(to);
  }
  const point = at === null ? null : points[at];
  return (
    <div className="nj-weekly">
      <div className="nj-week" tabIndex={0} role="group" aria-label={label} aria-describedby={id} onKeyDown={move} onFocus={() => setAt((a) => a ?? n - 1)} onBlur={() => setAt(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {gaps.map((g) => <rect key={g.from} className="nj-week__gap" x={pct(g.a)} y="0" width={pct(g.b - g.a)} height="100" />)}
          {ground && <path className="nj-week__ground" d={ground} />}
          {mark && <line className="nj-week__mark" x1="0" x2="100" y1={pct(y(mark.value))} y2={pct(y(mark.value))} />}
          <path className="nj-week__line" d={line} />
        </svg>
        <div aria-hidden="true">
          {gaps.filter((g) => g.to - g.from + 1 >= GAP_WORDS_FROM).map((g) => <span key={g.from} className="nj-week__tag" style={{ left: `${pct((g.a + g.b) / 2)}%`, top: "28%" }}>no report</span>)}
          {mark && <span className="nj-week__tag" data-tone="hot" data-flip={y(mark.value) > 72 ? "" : undefined} style={{ left: 0, top: `${pct(y(mark.value))}%` }}>{mark.text}</span>}
          {pieces.filter((r) => r.from === r.to && r.from !== n - 1).map((r) => <i key={r.from} className="nj-week__lone" style={{ left: `${pct(x(r.from))}%`, top: `${pct(y(points[r.from]!.value!))}%` }} />)}
          {newest !== null && <i className="nj-week__dot" data-tone={mark && newest < mark.value ? "hot" : undefined} style={{ left: `${pct(x(n - 1))}%`, top: `${pct(y(newest))}%` }} />}
          {at !== null && point?.value != null && <i className="nj-week__at" style={{ left: `${pct(x(at))}%`, top: `${pct(y(point.value))}%` }} />}
          {point && <span className="nj-week__read">{point.read}</span>}
        </div>
      </div>
      <p id={id} className="nj-sr" role="status">{point?.read ?? ""}</p>
      <div className="nj-sr">
        <table>
          <caption>{table.caption}</caption>
          <thead><tr><th scope="col">{table.head[0]}</th><th scope="col">{table.head[1]}</th></tr></thead>
          <tbody>{table.rows.map(([a, b], i) => <tr key={i}><th scope="row">{a}</th><td>{b}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
