import { useEffect, useRef } from "react";
import type { components } from "../../api/schema";
import { useIncident } from "../../api/queries";
import { firstSentences, titleOf } from "../../lib/titles";
import { progressView } from "../../lib/progress";
import { slackHref } from "../../lib/slack";
import { LinkButton } from "../../ui/button";
import { Aside } from "../../ui/page";
import { Bone } from "../../ui/read";
import { Decision } from "../overview/Decision";

type Row = components["schemas"]["IncidentRow"];

const SENTENCES = 2;
const CAUSE_MAX = 320;

/**
 * The incident beside the list: what the row knows at once, then what the detail adds. The detail is read once per
 * incident, and again only when the list's own refresh changed the row's words. Keyed by the incident, so that
 * nothing of another one is carried over.
 */
export function Preview({ row, now }: { row: Row; now: Date }) {
  const detail = useIncident(row.id, true, false);
  const { refetch } = detail;
  const stage = useRef(row.progress.stage);
  useEffect(() => {
    if (stage.current === row.progress.stage) return;
    stage.current = row.progress.stage;
    void refetch();
  }, [row.progress.stage, refetch]);

  const d = detail.data;
  const cause = d ? firstSentences(d.rca, SENTENCES, CAUSE_MAX) || firstSentences(row.root_cause ?? "", SENTENCES, CAUSE_MAX) : "";
  const decision = progressView(row.progress, now).kind;
  return (
    <Aside label="Preview">
      <div className="nj-top">
        <p className="nj-muted nj-small" translate="no">{[row.alertname, row.namespace].filter(Boolean).join(", ")}</p>
        <h2>{titleOf(row)}</h2>
        {d ? (cause && <p className="nj-dim">{cause}</p>) : detail.isError ? <p role="alert">This incident could not be read.</p>
          : <><Bone w="100%" h={16} /><Bone w="86%" h={16} /><span className="nj-sr" role="status">Loading the incident</span></>}
      </div>
      {!detail.isError && (decision === "needs" || decision === "working" || decision === "failed") && <Decision small row={row} detail={detail} now={now} />}
      {/* The incident's events stand here. */}
      <div className="nj-actions">
        <LinkButton to={`/incidents/${row.id}`} kind="primary">Open the incident</LinkButton>
        {d?.slack && <LinkButton href={slackHref(d.slack)} icon="thread">Slack thread</LinkButton>}
      </div>
    </Aside>
  );
}
