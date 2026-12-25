import { useState } from "react";
import type { components } from "../../api/schema";
import { fmtInt } from "../../lib/format";
import { Button } from "../../ui/button";

type Call = components["schemas"]["ThreadCall"];
type Result = components["schemas"]["ThreadResult"];

/** A call: its name, and its arguments behind a button. The agent sends only the start of long ones, and the page says when that is what it has. */
function CallStep({ c }: { c: Call }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <span aria-hidden="true">→</span><span className="nj-sr">Call</span>
      <code translate="no" className="nj-trace__name">{c.name}</code>
      <Button kind="quiet" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} the arguments of ${c.name}`} onClick={() => setOpen(!open)}>Arguments</Button>
      {open && (
        <>
          <code translate="no" className="nj-trace__in">{c.input}</code>
          {c.input.endsWith("…") && <span className="nj-trace__note">Only the start of the arguments is kept.</span>}
        </>
      )}
    </li>
  );
}

/** A result: how long it was and its first line. The rest of it never leaves the agent. */
const ResultStep = ({ r }: { r: Result }) => (
  <li>
    <span aria-hidden="true">←</span>
    <span className="nj-trace__size"><span className="nj-sr">Result, </span>{fmtInt(r.size)} characters</span>
    {r.first_line ? <code translate="no" className="nj-trace__line">{r.first_line}</code> : <span className="nj-trace__line nj-muted">no first line shown</span>}
  </li>
);

/** The steps between two speeches: what it called, then what came back. */
export const Trace = ({ calls, results }: { calls: Call[]; results: Result[] }) =>
  calls.length + results.length === 0 ? null : <ol className="nj-trace">{calls.map((c, i) => <CallStep key={`c${i}`} c={c} />)}{results.map((r, i) => <ResultStep key={`r${i}`} r={r} />)}</ol>;
