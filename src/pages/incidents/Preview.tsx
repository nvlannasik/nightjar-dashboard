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
 * The incident beside the list: what the row knows at once (the head and the cause), then what the detail adds (the
 * block of a decision, the Slack thread), under placeholders of their size. The detail is read once per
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
  const cause = firstSentences(row.root_cause ?? "", SENTENCES, CAUSE_MAX);
  const decision = progressView(row.progress, now).kind;
  return (
    <Aside label="Preview">
      <div className="nj-top">
        <p className="nj-muted nj-small" translate="no">{[row.alertname, row.namespace].filter(Boolean).join(", ")}</p>
        <h2>{titleOf(row)}</h2>
        {cause && <p className="nj-dim">{cause}</p>}
        {detail.isError && <p role="alert">This incident could not be read.</p>}
      </div>
      {!detail.isError && (decision === "needs" || decision === "working" || decision === "failed") && <Decision small row={row} detail={detail} now={now} />}
      {/* The incident's events stand here. */}
      <div className="nj-actions">
        <LinkButton to={`/incidents/${row.id}`} kind="primary">Open the incident</LinkButton>
        {d ? d.slack && <LinkButton href={slackHref(d.slack)} icon="thread">Slack thread</LinkButton> : !detail.isError && <Bone w="132px" h={40} />}
      </div>
    </Aside>
  );
}
