import type { ReactNode } from "react";
import { Link } from "react-router";
import { fmtDuration, fmtInt } from "../lib/format";
import { tone } from "./tone";

export type Stat = {
  label: string;
  value: string;
  sub?: string;
  /** Only where the number IS the bad news: a tone on every tile is a tone on none. */
  tone?: string;
  delta?: ReactNode;
  /** Where this figure leads. A tile without one stays inert. */
  href?: string;
  /** What a reader who hears the link rather than sees the tile is told; set it with href. */
  hrefLabel?: string;
  /** The one figure the page is ABOUT; at most one per shelf. */
  lead?: boolean;
  /** The value is an identifier (a namespace): the browser must not translate it. */
  ident?: boolean;
};

// `facts` is a shelf of identity (a namespace, a timestamp) rather than measurement; `pair` is
// a two-item shelf inside a panel, which is already the card.
export function StatList({ items, variant }: { items: Stat[]; variant?: "facts" | "pair" }) {
  return (
    <dl className={variant ? `stats ${variant}` : "stats"}>
      {items.map((s) => (
        <div key={s.label} className="stat" data-tone={tone(s.tone) || undefined}
          data-linked={s.href ? "" : undefined} data-lead={s.lead ? "" : undefined}>
          <dt>
            {/* The link wraps the LABEL and stretches over the card with ::after: <a> is not a
                permitted child of <dl>, and a name that is a phrase beats one full of digits. */}
            {s.href
              ? <Link className="stat-link" to={s.href} aria-label={s.hrefLabel}><span className="lbl">{s.label}</span></Link>
              : <span className="lbl">{s.label}</span>}
            {s.delta}
          </dt>
          <dd translate={s.ident ? "no" : undefined}>{s.value}{s.sub && <span>{s.sub}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

// The same figure, one window ago. Direction and judgement are separate inputs and neither is
// derived from the other: more incidents is bad and a shorter time to resolve is good. `better`
// decides the colour, the arrow only reports the way the number moved. Nothing is drawn against
// a zero or null previous: every figure is then up by infinity, which is not a finding.
export function Delta({ current, previous, better, unit, vs }: {
  current: number | null; previous: number | null; better: "lower" | "higher";
  unit?: "pp" | "count" | "duration"; vs?: string;
}) {
  if (current === null || previous === null || previous === 0) return null;
  const diff = current - previous;
  const dir = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  // An unchanged figure is neither good news nor bad.
  const t = dir === "flat" ? undefined : (dir === "up") === (better === "higher") ? "ok" : "critical";
  const size = Math.abs(diff);
  // Percentage POINTS: the figure above is already a percentage.
  const text = unit === "duration" ? fmtDuration(size) : unit === "pp" ? `${fmtInt(Math.round(size))}pp` : fmtInt(size);
  return <span className="delta" data-dir={dir} data-tone={t}>{text}{vs && <span className="vs">vs {vs}</span>}</span>;
}
