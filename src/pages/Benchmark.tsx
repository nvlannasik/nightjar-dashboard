import { useBenchHistory } from "../api/queries";
import { fmtElapsed } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Aside, Page, PageHead, Section, Split } from "../ui/page";
import { Lines } from "../ui/rows";
import { Read, SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { Cases } from "./bench/Cases";
import { ByModel, Shelf } from "./bench/Rates";
import { isSpot, newestFirst, OLD_AFTER_MS, sentence, spotLine, type Run } from "./bench/runs";
import { Why } from "./bench/Why";

const RECORD = (
  <>Runs are recorded by adding a line to <code translate="no">bench/results/history.jsonl</code> in the nightjar repository. The agent reads that file out of its image, so a run recorded later appears after the next build. The runner that writes the line, in Go, is still to come.</>
);

/** How long ago, and whether that is long enough for the score to describe another agent. */
function Ago({ run }: { run: Run | undefined }) {
  const now = useNow(60_000);
  const at = run ? Date.parse(run.at) : NaN;
  if (!run) return null;
  if (!Number.isFinite(at)) return <span className="nj-muted nj-small">last run at a time that could not be read</span>;
  const ms = now.getTime() - at;
  const old = ms > OLD_AFTER_MS;
  return old
    ? <span className="nj-live" data-state="old">last run {fmtElapsed(ms)} ago, old</span>
    : <span className="nj-muted nj-small">last run {ms < 60_000 ? "just now" : `${fmtElapsed(ms)} ago`}</span>;
}

/** How the agent does on made-up incidents: the last whole run, its cases, why it lost points, and how each model fared. */
export function Benchmark() {
  const q = useBenchHistory();
  const runs = q.data ? newestFirst(q.data.runs) : [];
  const suite = runs.filter((r) => !isSpot(r));
  const spots = runs.filter(isSpot);
  const last = suite[0];
  return (
    <>
      <PageHead crumbs={["Benchmark"]} live={q.data && <Ago run={last} />} />
      <Read query={q} what="The benchmark" loading={<SceneBones label="Loading the benchmark" />}>
        {(h) => {
          const spotNewest = runs[0] && isSpot(runs[0]) ? runs[0] : null;
          const lede = !last
            ? "A run puts made-up incidents through the real investigation and scores what it writes."
            : `Made-up incidents go through the real investigation ${last.attempts === 1 ? "once each, which says nothing of how steady the answers are" : `${last.attempts} times each`}. A case counts only when every answer is right.${spotNewest ? ` A spot check ran after it, on ${spotLine(spotNewest).when}; it has no rate.` : ""}`;
          return (
            <>
              <Scene title={<span role="status">{sentence(last, spots.length)}</span>} lede={lede} />
              {!last && spots.length === 0 && <Page><Section title="No run yet"><p className="nj-muted">{RECORD}</p></Section></Page>}
              {(last || spots.length > 0) && (
                <Split side="right">
                  <Page>
                    {last && <><Shelf last={last} before={suite[1]} /><Cases history={h} /><Why run={last} /></>}
                    {spots.length > 0 && (
                      <Section title="Spot checks" note="a part of the cases: counted by case, never compared as a score">
                        <Lines>{spots.map((r) => { const s = spotLine(r); return (
                          <div className="nj-line" key={r.at}><span className="nj-line__grow"><span className="nj-strong">{s.when}</span> <code className="nj-dim" translate="no">{s.scope}</code></span><span className="nj-muted nj-small">{s.says}</span></div>
                        ); })}</Lines>
                      </Section>
                    )}
                    <Section title="How a run is recorded"><p className="nj-dim">{RECORD}</p></Section>
                  </Page>
                  <Aside label="By model"><ByModel configs={h.by_config} /></Aside>
                </Split>
              )}
            </>
          );
        }}
      </Read>
    </>
  );
}
