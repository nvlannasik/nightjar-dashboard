import { Link } from "react-router";
import { useIncident, useThreads } from "../../api/queries";
import type { components } from "../../api/schema";
import { slackHref } from "../../lib/slack";
import { Aside, Section } from "../../ui/page";
import { Kv, Links } from "../../ui/rows";
import { At } from "../../ui/time";
import { forgottenWords, startedAt } from "./threads";

type T = components["schemas"]["Thread"];

/** The steps of a conversation, whole: a plain link to the agent's own answer, which the session's cookie lets through. */
const traceHref = (ts: string): string => `${window.location.origin}/api/v1/traces/${encodeURIComponent(ts)}`;

/** What a conversation is: its incident, its length, how long it is kept, its playbooks, and the ways on. */
export function ThreadPane({ t, now }: { t: T; now: Date }) {
  // The Slack channel is the incident's to say; a thread that has none, or an incident that cannot be read, has no link to it.
  const inc = useIncident(t.incident?.id ?? 0, !!t.incident, false);
  const slack = inc.data?.slack;
  // Whether the agent keeps conversations in its own process is the list's to say; the same read as the list's (one cache entry).
  const inMemory = useThreads().data?.in_memory ?? false;
  return (
    <Aside label="About this conversation">
      <Kv rows={[
        ["Incident", t.incident ? <Link className="nj-link" to={`/incidents/${t.incident.id}`}>#{t.incident.id}, {t.incident.resolved ? "resolved" : "open"}</Link> : <span className="nj-muted">none</span>],
        ["Messages", String(t.messages.length)],
        // The thread's own timestamp is the time of its first message.
        ["Started", <At key="s" at={startedAt(t.thread_ts)} now={now} />],
        ["Forgotten", t.held ? forgottenWords(t.ttl_seconds, inMemory) : <span className="nj-muted">already</span>],
        ...(t.held ? [["Analysis sent", t.rca_sent ? "yes" : "no"] as [string, string]] : []),
      ]} />
      {t.held && (
        <Section title="Playbooks it loaded">
          {t.skills.length ? <Links items={t.skills.map((s) => ({ label: s, to: `/context/${encodeURIComponent(s)}` }))} /> : <p className="nj-muted">no playbook</p>}
        </Section>
      )}
      <Section title="Elsewhere">
        <Links items={[
          ...(slack ? [{ label: "Slack thread", href: slackHref(slack), icon: "thread" as const }] : []),
          { label: "Download the steps", href: traceHref(t.thread_ts), icon: "download" as const },
        ]} />
      </Section>
    </Aside>
  );
}
