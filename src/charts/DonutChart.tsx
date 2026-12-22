import { Link } from "react-router";
import { BOX, R, donutArcs } from "./geometry";
import type { Slice } from "./geometry";

/**
 * A ring of shares with its total in the hole. The legend beside it is the reading and the ring
 * the glance, so every slice prints its name and count as text. The first arc starts at twelve
 * o'clock (the stylesheet turns the ring a quarter back).
 */
export function DonutChart({ slices, label }: { slices: Slice[]; label: string }) {
  const { arcs, total } = donutArcs(slices.map((s) => s.value));
  if (total === 0) return <figure className="donut"><p className="donut-blank">no data yet</p></figure>;
  const counts = slices.map((s) => (Number.isFinite(s.value) && s.value > 0 ? s.value : 0));
  const readOut = slices.map((s, i) => `${s.label} ${counts[i]}`).join(", ");
  const c = BOX / 2;
  return (
    <figure className="donut">
      <div className="donut-ring" role="img" aria-label={`${label}: ${readOut}`}>
        <svg viewBox={`0 0 ${BOX} ${BOX}`} aria-hidden="true" focusable="false">
          <circle className="donut-track" cx={c} cy={c} r={R} />
          {arcs.map((a, i) => a && (
            <circle key={i} className="donut-arc" data-tone={slices[i]!.tone || undefined} cx={c} cy={c} r={R}
              strokeDasharray={`${a.dash} ${a.rest}`} strokeDashoffset={a.offset} />
          ))}
        </svg>
        <p className="donut-total"><b>{total}</b><span>total</span></p>
      </div>
      <ul className="donut-legend">
        {slices.map((s, i) => {
          const inner = (
            <>
              <span className="donut-swatch" aria-hidden="true" />
              <span className="donut-name">{s.label}</span>
              <span className="donut-n">{counts[i]}</span>
            </>
          );
          return (
            <li key={i} data-tone={s.tone || undefined}>
              {s.href ? <Link to={s.href} aria-label={`${s.label}: ${counts[i]} incidents`}>{inner}</Link> : inner}
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
