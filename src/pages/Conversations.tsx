import { useThreads } from "../api/queries";
import { fmtInt } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Live, Page, PageHead } from "../ui/page";
import { Bone, Read } from "../ui/read";
import { Row, Rows } from "../ui/rows";
import { Scene } from "../ui/scene";
import { At } from "../ui/time";
import { aboutThread, incidentLine, leftWords, startedAt, threadHref, threadsSaid } from "./memory/threads";

/** The conversations the agent still holds, newest first: what each is about, how long it is, which playbooks it carries, how long is left. */
export function Conversations() {
  const q = useThreads();
  const now = useNow();
  const p = q.data;
  const said = p ? threadsSaid(p.items, p.in_memory) : null;
  return (
    <>
      <PageHead crumbs={["Conversations"]} live={p && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Scene title={p ? <span role="status">{said!.title}</span> : q.isPending ? <Bone w="min(420px, 80%)" h={34} /> : "Conversations"} lede={said?.lede} />
      <Page>
        <Read query={q} what="The conversations" place="section">
          {(a) => a.items.length === 0 ? null : (
            <Rows>
              {a.items.map((t) => (
                <Row key={t.thread_ts} to={threadHref(t.thread_ts)} title={<span translate="no">{aboutThread(t.incident)}</span>}
                  sub={t.incident ? <span translate="no">{incidentLine(t.incident)}</span> : <>Started <At at={startedAt(t.thread_ts)} now={now} /></>}
                  end={<span className="nj-row__left">{leftWords(t.ttl_seconds, a.in_memory)}</span>}>
                  <span className="nj-row__fact nj-dim">{fmtInt(t.messages)} message{t.messages === 1 ? "" : "s"}</span>
                  <span className="nj-row__fact nj-row__fact--wide nj-muted nj-small" translate="no">{t.skills.length ? t.skills.join(", ") : "no playbook"}</span>
                </Row>
              ))}
            </Rows>
          )}
        </Read>
      </Page>
    </>
  );
}
