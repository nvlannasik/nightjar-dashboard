import type { components } from "../../api/schema";
import { FactStrip } from "../../ui/figures";
import { Meter } from "../../ui/meter";
import { Section } from "../../ui/page";
import { facts, pct, type Run } from "./runs";

type Config = components["schemas"]["BenchConfig"];

/** The four figures of the last whole run. */
export const Shelf = ({ last, before }: { last: Run; before: Run | undefined }) => <FactStrip facts={facts(last, before)} />;

/** The configurations that were measured, each with the share of its tries that passed (tries that never reached the model are not counted by the agent). */
export function ByModel({ configs }: { configs: Config[] }) {
  return (
    <Section title="By model">
      {configs.length === 0 ? <p className="nj-muted">No whole run is on record, so no model was measured.</p> : (
        <div className="nj-lines">
          {configs.map((c) => {
            const share = c.attempts > 0 ? c.passed / c.attempts : null;
            return (
              <div className="nj-model" key={c.backends}>
                <span className="nj-actions nj-model__head"><span className="nj-medium nj-model__name" translate="no">{c.backends}</span><span className="nj-num">{share === null ? "—" : pct(share)}</span></span>
                {share !== null && <Meter parts={[{ fill: "c1", pct: share * 100 }]} />}
                <span className="nj-muted nj-small">
                  {c.attempts > 0 ? `${c.passed} of ${c.attempts} tries` : "no try counted"}, {c.runs} {c.runs === 1 ? "run" : "runs"}{c.clean_runs > 0 ? `, ${c.clean_runs} right every time` : ""}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}
