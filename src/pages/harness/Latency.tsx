import { Section } from "../../ui/page";
import { plural } from "../../lib/words";
import type { Lat } from "./gates";

/** The model calls of the week, one line a backend on one scale: a mark at the middle, a bar to the slowest 5%. */
export function Latency({ rows, silent = [] }: { rows: Lat[]; silent?: string[] }) {
  return (
    <Section title="How long a model takes to answer" note={rows.length > 0 ? "the mark is the middle, the bar reaches the slowest 5%, this week" : undefined}>
      {rows.length === 0 ? <p className="nj-muted">No model call was timed this week.</p> : (
        <div className="nj-lines">
          {rows.map((l) => (
            <div className="nj-line" key={l.backend}>
              <span className="nj-lat__name">
                <b className="nj-strong" translate="no">{l.backend}</b>
                <span className="nj-muted nj-small">{plural(l.calls, "call", "calls")}</span>
              </span>
              <span className="nj-lat__track nj-line__grow" role="img" aria-label={`${l.backend}: ${l.says}`}>
                <i className="nj-c2" style={{ left: `${l.left.toFixed(1)}%`, width: `${l.width.toFixed(1)}%` }} />
                <i className="nj-c1 nj-lat__mark" style={{ left: `${l.left.toFixed(1)}%` }} />
              </span>
              <span className="nj-lat__says nj-num">{l.says}</span>
            </div>
          ))}
        </div>
      )}
      {rows.length > 0 && silent.map((b) => <p key={b} className="nj-muted nj-small nj-lat__silent">{`${b}: no answer was timed this week`}</p>)}
    </Section>
  );
}
