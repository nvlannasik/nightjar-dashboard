import type { components } from "../../api/schema";
import { fmtInt } from "../../lib/format";
import { Meter } from "../../ui/meter";
import { Section } from "../../ui/page";
import { barOf, NO_MODEL, roomWords, shareWords, sharedReserve, toolsUnknown } from "./budget";

type Ctx = components["schemas"]["AgentContext"];

const LEGEND: [string, string][] = [["nj-c1", "Rules"], ["nj-c2", "Tools"], ["nj-c3", "Kept for the answer"], ["nj-free", "Left for evidence"]];

/** One bar for each backend, each its own whole window. */
export function Windows({ c }: { c: Ctx }) {
  const known = !toolsUnknown(c);
  return (
    <Section title="Where the window goes" note="each bar is one backend's whole window">
      {c.backends.length === 0 ? <p className="nj-muted">The agent has no backend to read a window from.</p> : (
        <div className="nj-windows">
          {c.backends.map((b, i) => {
            const room = roomWords(b, known);
            const most = known ? sharedReserve(c, b) : null;
            return (
              <div className="nj-window" key={i}>
                <div className="nj-window__head">
                  <span>
                    <b className="nj-strong" translate="no">{b.name}</b>{" "}
                    <span className="nj-muted">{b.model !== NO_MODEL && <><span translate="no">{b.model}</span>, </>}{fmtInt(b.window)} tokens{c.backends.length > 1 && b.name === c.effective.backend && ", the smallest window"}</span>
                  </span>
                  <span className={room.bad ? "nj-num nj-bad nj-medium" : "nj-num nj-dim"}>{room.text}</span>
                </div>
                <Meter xl parts={barOf(b, known)} />
                <p className="nj-muted nj-small">{shareWords(b, known)}{most !== null && ` The figure above keeps ${fmtInt(most)} for the longest answer any backend may give; this bar keeps its own ${fmtInt(b.reserve)}.`}</p>
              </div>
            );
          })}
          <ul className="nj-legend" aria-label="What the colours are">
            {LEGEND.map(([cls, word]) => <li key={cls}><i className={cls} />{word}</li>)}
          </ul>
        </div>
      )}
    </Section>
  );
}
