import { useContext } from "react";
import { Link } from "react-router";
import type { components } from "../../api/schema";
import { fmtDuration } from "../../lib/format";
import { slackHref } from "../../lib/slack";
import { titleOf } from "../../lib/titles";
import { LinkButton } from "../../ui/button";
import { Scene } from "../../ui/scene";
import { Way } from "../../ui/scene";
import { Sev } from "../../ui/status";
import { CheckAwaited } from "./useUnchecked";
import { startOf, wayOf } from "./way";

type D = components["schemas"]["IncidentDetail"];

/** "open for 1h 5m", "resolved after 1h 36m"; a row never recorded as fired says the time runs from when it was recorded. */
export function openFor(d: D, now: Date): string {
  const s = startOf(d);
  const from = Date.parse(s.at);
  if (d.resolved_at) {
    const ms = fmtDuration(Date.parse(d.resolved_at) - from);
    return s.fired ? `resolved after ${ms}` : `resolved ${ms} after it was recorded`;
  }
  return `open for ${fmtDuration(now.getTime() - from)}${s.fired ? "" : ", since it was recorded"}`;
}

/** The night of one incident: how bad and how long, what it is, the first sentence of the answer, and the way it has gone. */
export function Opening({ d, now, lede, clusters, block }: { d: D; now: Date; lede: string; clusters: boolean; block: boolean }) {
  const merged = d.parent_id !== null;
  const said = merged
    ? <>This alert is part of incident <Link className="nj-link" to={`/incidents/${d.parent_id}`}>#{d.parent_id}</Link>. Its investigation and any fix are recorded there.</>
    : d.rca.trim() === "" ? "The investigation ended before it had an answer. The Slack thread has the run." : lede;
  return (
    <Scene
      above={<>
        <Sev severity={d.severity} />
        <span translate="no">{d.alertname}</span>
        {d.namespace && <span className="nj-muted" translate="no">{d.namespace}</span>}
        {clusters && d.cluster && <span className="nj-muted" translate="no">{d.cluster}</span>}
        <span className="nj-medium">{openFor(d, now)}</span>
      </>}
      title={titleOf(d)} lede={said}
      // On a phone the pane is at the end of the page: with no block to carry the thread's link, it stands here.
      foot={!block && d.slack ? <span className="nj-only-phone"><LinkButton href={slackHref(d.slack)} kind="quiet" icon="thread">Open the Slack thread</LinkButton></span> : undefined}
    >
      <Way steps={wayOf(d, now, useContext(CheckAwaited))} over={d.resolved_at !== null} />
    </Scene>
  );
}
