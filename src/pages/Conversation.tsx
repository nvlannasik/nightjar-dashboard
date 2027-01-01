import { useParams } from "react-router";
import { useThread } from "../api/queries";
import type { components } from "../api/schema";
import { useNow } from "../lib/useNow";
import { Live, Page, PageHead, Split } from "../ui/page";
import { Ask } from "../ui/ask";
import { Read, SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { NotHere } from "../ui/nothere";
import { ThreadPane } from "./memory/ThreadPane";
import { Turn } from "./memory/Turn";
import { aboutThread, THREAD_TS } from "./memory/threads";

type T = components["schemas"]["Thread"];
const BACK = { to: "/memory/threads", label: "Back to the conversations" };
const NOT_HERE = "There is no conversation at this address.";

function Body({ t, now }: { t: T; now: Date }) {
  return (
    <>
      <Scene title={t.held ? aboutThread(t.incident) : "Nothing is held of this conversation any more"}
        lede={t.held ? "What the agent holds of this conversation: what was said, and each call it made with what came back." : `The agent no longer has the messages of this thread.${t.incident ? ` The incident it was opened for is in the pane.` : ""}`} />
      <Split side="right">
        <Page>
          {t.held && (t.messages.length === 0 ? <p className="nj-muted">The conversation holds no message.</p> : <div className="nj-talk">{t.messages.map((m, i) => <Turn key={i} m={m} />)}</div>)}
          {t.held && <Ask ts={t.thread_ts} label="Write to the agent" send="Send" />}
        </Page>
        <ThreadPane t={t} now={now} />
      </Split>
    </>
  );
}

/** One conversation, as the agent holds it: what was said, in order, with the calls it made between the speeches. */
export const Conversation = () => <One key={useParams().ts} ts={useParams().ts ?? ""} />;

function One({ ts }: { ts: string }) {
  const valid = THREAD_TS.test(ts);
  const q = useThread(ts, valid);
  const now = useNow();
  const t = q.data;
  const title = t ? aboutThread(t.incident) : "Conversation";
  return (
    <>
      <PageHead crumbs={[{ label: "Conversations", to: "/memory/threads" }, title]} title={title} live={t && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      {valid ? (
        <Read query={q} what="The conversation" loading={<SceneBones label="Loading the conversation" />} notFound={<NotHere title={NOT_HERE} back={BACK} />}>
          {(d) => <Body t={d} now={now} />}
        </Read>
      ) : <NotHere title={NOT_HERE} back={BACK} />}
    </>
  );
}
