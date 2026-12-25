import { Icon } from "../../ui/icon";
import { Section } from "../../ui/page";
import { CaseName } from "./Cases";
import { whyLost, type Run } from "./runs";

/** The last whole run's failures, a finding for each case and set of reasons, with how many of its tries it was in. */
export function Why({ run }: { run: Run }) {
  const found = whyLost(run);
  return (
    <Section title="Why the last run lost points">
      {found.length === 0 ? <p className="nj-muted">No failed try is on record for the last run.</p> : (
        <div className="nj-lines">
          {found.map((w) => (
            <div className="nj-line nj-line--top" key={`${w.id}-${w.thrown}-${w.reasons.join("|")}`}>
              <span className="nj-bad nj-line__icon"><Icon name="failed" /></span>
              <span className="nj-line__grow">
                <span className="nj-strong nj-block-line"><CaseName id={w.id} /></span>
                {w.thrown && <span className="nj-block-line nj-muted">It never reached the model, so the agent was not tried.</span>}
                {w.reasons.map((r, i) => <span key={i} className="nj-block-line nj-dim nj-why">{r}</span>)}
              </span>
              <span className="nj-muted nj-small">{w.attempts.length} of {run.attempts} {run.attempts === 1 ? "try" : "tries"}</span>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
