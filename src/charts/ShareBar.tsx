import type { CSSProperties } from "react";
import { Link } from "react-router";
import { shareWidths } from "./geometry";
import type { Slice } from "./geometry";

const mark = (s: Slice) => ({ "data-tone": s.tone || undefined, "data-lead": !s.tone && s.lead ? "" : undefined });

/**
 * Parts of one whole as a single stacked bar with its legend under it. The bar is not the
 * reading, the legend is: every part prints its name and its number, so nothing rests on colour.
 * A segment grows by its own value (flex-grow), so there is no percentage to round.
 */
export function ShareBar({ slices, label }: { slices: Slice[]; label: string }) {
  const { values, total } = shareWidths(slices.map((s) => s.value));
  if (total === 0) return <figure className="share"><p className="share-blank">no data yet</p></figure>;
  const readOut = slices.map((s, i) => `${s.label} ${s.display ?? values[i]}`).join(", ");
  return (
    <figure className="share">
      <div className="share-bar" role="img" aria-label={`${label}: ${readOut}`}>
        {/* A part of nothing keeps its legend line ("info 0" is a fact) and no segment. */}
        {slices.map((s, i) => values[i]! > 0 && <span key={i} {...mark(s)} style={{ "--w": values[i] } as CSSProperties} />)}
      </div>
      <ul className="share-legend">
        {slices.map((s, i) => {
          const inner = (
            <>
              <span className="share-swatch" aria-hidden="true" />
              <span className="share-name">{s.label}</span>
              <span className="share-n">{s.display ?? values[i]}</span>
            </>
          );
          return (
            <li key={i} {...mark(s)}>
              {s.href
                ? <Link to={s.href} aria-label={`${s.label}: ${values[i]} incidents`}>{inner}</Link>
                : <span className="share-item">{inner}</span>}
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
