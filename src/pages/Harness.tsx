import { useAgentContext, useHarnessStats } from "../api/queries";
import { fmtInt } from "../lib/format";
import { Live, Page, PageHead } from "../ui/page";
import { Empty, Read, SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { Checks } from "./harness/Checks";
import { checksOf, latencies, sentence, stepsThisWeek } from "./harness/gates";
import { Latency } from "./harness/Latency";

const COVERS = "The counts below also cover side investigations, conversations and fix proposals.";

/** What the code around the model did: how often each check stepped in, what became of it, and how long the model took. */
export function Harness() {
  const q = useHarnessStats();
  // The backends the agent holds, to say which of them was not timed; a read that fails says nothing of them. Read once per visit: only names are taken from it.
  const held = useAgentContext(false).data?.backends.map((b) => b.name) ?? [];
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
                lede={h.runs_7d === 0 ? (week > 0 ? `Checks stepped in ${fmtInt(week)} ${week === 1 ? "time" : "times"} this week all the same. ${COVERS}` : undefined) : `The agent finished ${fmtInt(h.runs_7d)} ${h.runs_7d === 1 ? "investigation" : "investigations"} this week. ${COVERS}`} />
              <Page>
                {checks.length === 0
                  ? <Empty title="No check has recorded a decision in 30 days">Every investigation writes its checks' decisions when it ends. This stays empty while none has run, or while the agent does not record them.</Empty>
                  : <Checks checks={checks} />}
                <Latency rows={latencies(h.llm)} silent={held.filter((n) => !h.llm.some((l) => l.backend === n))} />
              </Page>
            </>
          );
        }}
      </Read>
    </>
  );
}
