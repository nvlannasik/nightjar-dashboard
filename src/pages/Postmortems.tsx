import { usePostmortems } from "../api/queries";
import { fmtInt } from "../lib/format";
import { alertLine, titleOf } from "../lib/titles";
import { useNow } from "../lib/useNow";
import { count } from "../lib/words";
import { Live, Page, PageHead } from "../ui/page";
import { Read, RowBones, SceneBones } from "../ui/read";
import { Row, Rows } from "../ui/rows";
import { Scene } from "../ui/scene";
import { When } from "../ui/time";
import { whoText } from "../ui/who";
import { ByItself, HowMade } from "./postmortem/How";

/** The API returns at most this many drafts (the newest); a list of exactly this many is cut. */
const POSTMORTEM_CUT = 100;

const headline = (n: number) =>
  n === POSTMORTEM_CUT ? `The latest ${fmtInt(n)} drafts` : `${count(n)} ${n === 1 ? "incident has" : "incidents have"} a draft to review`;

/** Every incident that has a draft, newest draft first. A draft is made in Slack, so the empty state says that, not "create". */
export function Postmortems() {
  const q = usePostmortems();
  const now = useNow();
  return (
    <>
      <PageHead crumbs={["Postmortems"]} live={q.data && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what="The postmortem drafts" loading={<><SceneBones label="Loading the postmortem drafts" /><Page><RowBones label="Loading the postmortem drafts" /></Page></>}>
        {({ items }) => items.length === 0 ? (
          <Scene title="No postmortem drafts yet" lede={<HowMade />} />
        ) : (
          <>
            <Scene title={headline(items.length)} lede="Times and durations come from the record. The story around them is written by the model, so read it before you share it." />
            <Page>
              <Rows>
                {items.map((r) => (
                  <Row key={r.incident_id} to={`/incidents/${r.incident_id}/postmortem`} title={titleOf(r)}
                    sub={<span translate="no">{alertLine(r) ? `Incident #${r.incident_id}, ${alertLine(r)}` : `Incident #${r.incident_id}${r.namespace ? `, ${r.namespace}` : ""}`}</span>}
                    end={<When at={r.created_at} now={now} />}>
                    <span className="nj-dim nj-row__by">{r.requested_by ? `Asked for by ${whoText(r.requested_by)}` : "Written by the agent"}</span>
                    <span className="nj-muted nj-small nj-row__rev">draft {r.revisions}</span>
                  </Row>
                ))}
              </Rows>
              <p className="nj-muted nj-note"><HowMade /> <ByItself /></p>
            </Page>
          </>
        )}
      </Read>
    </>
  );
}
