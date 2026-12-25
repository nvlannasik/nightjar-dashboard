import { useHarnessStats } from "../api/queries";
import { fmtInt } from "../lib/format";
import { Live, Page, PageHead } from "../ui/page";
import { Empty, Read, SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { Checks } from "./harness/Checks";
import { checksOf, latencies, sentence, stepsThisWeek } from "./harness/gates";
import { Latency } from "./harness/Latency";

const LEDE = "Each check looks at what the model does and steps in when it cuts a corner. Checks run in conversations too, so a count can be larger than the investigations.";

/** What the code around the model did: how often each check stepped in, what became of it, and how long the model took. */
export function Harness() {
  const q = useHarnessStats();
  return (
    <>
      <PageHead crumbs={["Harness"]} live={q.data && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what="The harness" loading={<SceneBones label="Loading the harness" />}>
        {(h) => {
          const checks = checksOf(h.gates);
          const week = stepsThisWeek(checks);
          return (
            <>
              <Scene title={<span role="status">{sentence(h.runs_7d, checks)}</span>}
                lede={h.runs_7d === 0 && week > 0 ? `${LEDE} They stepped in ${fmtInt(week)} ${week === 1 ? "time" : "times"} this week, in runs that were not investigations.` : LEDE} />
              <Page>
                {checks.length === 0
                  ? <Empty title="No check has recorded a decision in 30 days">Every investigation writes its checks' decisions when it ends. This stays empty while none has run, or while the agent does not record them.</Empty>
                  : <Checks checks={checks} />}
                <Latency rows={latencies(h.llm)} />
              </Page>
            </>
          );
        }}
      </Read>
    </>
  );
}
