import type { components } from "../../api/schema";
import { Events } from "../../ui/events";
import { Section } from "../../ui/page";
import { eventsOf, type EventItem } from "./events";

type D = components["schemas"]["IncidentDetail"];

/** An entry as the part draws it: the sha of a commit is a link. */
export const drawn = (e: EventItem) => ({
  ...e,
  text: e.commit ? <>{e.text}{e.text ? ", " : ""}<span className="nj-sr">commit </span>{e.commit.url
    ? <a className="nj-link nj-mono" href={e.commit.url} target="_blank" rel="noreferrer noopener">{e.commit.sha}</a>
    : <span className="nj-mono">{e.commit.sha}</span>}</> : e.text,
});

/** What happened, in time order; under it what could not be read, or that nothing changed before the alert. */
export function Happened({ d, now }: { d: D; now: Date }) {
  const ch = d.changes;
  const none = ch && ch.unread.length === 0 && ch.changes.length + ch.commits.length === 0;
  return (
    // The old panels' addresses land here: what changed and what was said in reply are in this list now.
    <Section title="What happened" id="happened">
      <span id="changes" /><span id="feedback" />
      <Events items={eventsOf(d, now).map(drawn)} />
      {ch && ch.unread.length > 0 && <p className="nj-muted nj-small">Not read: {ch.unread.join("; ")}</p>}
      {none && <p className="nj-muted nj-small">No changes were found before the alert.</p>}
    </Section>
  );
}
