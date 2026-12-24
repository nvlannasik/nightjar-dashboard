import { useEffect, useMemo } from "react";
import type { components } from "../../api/schema";
import { useIncident } from "../../api/queries";
import { causeOf, titleOf } from "../../lib/titles";
import { progressView } from "../../lib/progress";
import { slackHref } from "../../lib/slack";
import { LinkButton } from "../../ui/button";
import { Aside } from "../../ui/page";
import { Bone } from "../../ui/read";
import { Events } from "../../ui/events";
import { Decision } from "../overview/Decision";
import { eventsOf } from "../incident/events";
import { useRereading } from "../incident/useFollow";
import { closing } from "../incident/way";
import { drawn } from "../incident/Happened";
import { partsOf } from "../incident/Body";

type Row = components["schemas"]["IncidentRow"];

/**
 * The incident beside the list: what the row knows at once (the head and the cause), then what the detail adds (the
 * block of a decision, the Slack thread), under placeholders of their size. The detail is read once per
 * incident, and again only when it is older than the row (their stages differ). Keyed by the incident, so that
 * nothing of another one is carried over.
 */
export function Preview({ row, now }: { row: Row; now: Date }) {
  const detail = useIncident(row.id, true, false);
  const { refetch } = detail;
  const d = detail.data;
  // A detail that is older than its row (cached, or the list refreshed since) is read again, once for each pair of stages.
  const seen = d?.progress.stage;
  useEffect(() => {
    if (seen !== undefined && seen !== row.progress.stage) void refetch();
  }, [seen, row.progress.stage, refetch]);

  // The window ended by the clock: the line "Reading the incident again." is true only if it does.
  const last = d?.remediations.at(-1);
  useRereading(!!d && !!last && closing(d, last, now), row.id);

  // The row's stored cause until the detail is there; then the page's own sentence, by the page's own function. Parsed once per text.
  const stored = useMemo(() => causeOf(row.root_cause ?? ""), [row.root_cause]);
  const rca = d?.rca ?? "";
  const merged = d?.parent_id != null;
  const lede = useMemo(() => (rca ? partsOf(rca, merged).lede : ""), [rca, merged]);
  const cause = d && lede ? lede : stored;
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
      {/* What happened, the newest six, once the detail is there. */}
      {d && <Events items={eventsOf(d, now, 6).map(drawn)} />}
      <div className="nj-actions">
        {/* A block that asks already leads here with its own button. */}
        <LinkButton to={`/incidents/${row.id}`} kind={decision === "needs" ? "secondary" : "primary"}>Open the incident</LinkButton>
        {d ? d.slack && <LinkButton href={slackHref(d.slack)} icon="thread">Slack thread</LinkButton> : !detail.isError && <Bone w="132px" h={40} />}
      </div>
    </Aside>
  );
}
