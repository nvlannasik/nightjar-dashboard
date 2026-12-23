import { Fragment } from "react";
import type { Step } from "./lifecycle";

// An action name is snake_case with no break point: <wbr> after each underscore lets a narrow
// step wrap it at a word instead of mid-letter.
const Breaks = ({ text }: { text: string }) =>
  text.split(/(?<=_)/).map((p, i) => <Fragment key={i}>{i > 0 && <wbr />}{p}</Fragment>);

export function Lifecycle({ steps }: { steps: Step[] }) {
  return (
    <ol className="card lifecycle" aria-label="Incident lifecycle">
      {steps.map((s) => (
        <li key={s.label} data-state={s.state}>
          <span className="lc-label">{s.label}</span>
          <span className="lc-value" translate={s.label === "Remediation" ? "no" : undefined}><Breaks text={s.value} /></span>
          {s.sub && <span className="lc-sub">{s.sub}</span>}
        </li>
      ))}
    </ol>
  );
}
