import type { CSSProperties } from "react";
import { lineGeometry } from "./geometry";

export type Point = { label: string; value: number };

// The drawing is an SVG because a line is geometry, but it holds the line and nothing else:
// every piece of text is HTML at the page's own sizes, laid out in the same grid tracks the
// ticks use. A viewBox that held its text scaled the type with the box (4px labels on a phone).
// Positions reach CSS as custom properties; the SVG is a unit square stretched with
// preserveAspectRatio="none", its stroke kept at 2px by vector-effect.
export function LineChart({ points, label }: { points: Point[]; label: string }) {
  const caption = <figcaption className="chart-caption">{label} · the last point is the period in progress</figcaption>;
  // An empty series is the normal state of a fresh deployment, not an edge case.
  if (points.length === 0) return <figure className="chart"><p className="chart-plot chart-blank">no data yet</p>{caption}</figure>;

  const g = lineGeometry(points.map((p) => p.value));
  const readOut = points.map((p) => `${p.label} ${p.value}`).join(", ");
  return (
    <figure className="chart" style={{ "--n": points.length } as CSSProperties}>
      <div className="chart-plot" role="img" aria-label={`${label}: ${readOut}`}>
        {g.stroke && (
          <svg className="chart-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <polygon className="chart-area" points={g.area!} />
            <polyline className="chart-stroke" points={g.stroke} />
          </svg>
        )}
        {points.map((p, i) => (
          <div key={i} className="chart-col" style={{ "--h": `${g.h[i]}%` } as CSSProperties} title={`${p.label}: ${p.value}`}
            data-current={i === g.current ? "" : undefined} data-peak={i === g.peakAt ? "" : undefined}>
            <span className="chart-value">{p.value}</span>
            <i className="chart-dot" />
          </div>
        ))}
      </div>
      <div className="chart-axis" data-dense={g.dense ? "" : undefined} aria-hidden="true">
        {points.map((p, i) => (
          <span key={i} className="chart-tick" data-thin={g.thin[i] ? "" : undefined} data-thin4={g.thin4[i] ? "" : undefined}>{p.label}</span>
        ))}
      </div>
      {caption}
    </figure>
  );
}
