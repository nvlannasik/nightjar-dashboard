import { useState } from "react";
import type { components } from "../../api/schema";
import { plural } from "../../lib/words";
import { Bar } from "../../ui/figures";
import { Section } from "../../ui/page";
import { Line, Lines } from "../../ui/rows";
import { When } from "../../ui/time";
import { Recurring } from "./Lists";

type O = components["schemas"]["Overview"];

/** What the API sends at most; a list of this length may be longer than it shows. */
const CAUSES_MAX = 5;

// An older agent sends neither field: that reads as no cause.
const causesOf = (o: O) => (o.causes as O["causes"] | undefined) ?? [];

/**
 * "What is behind them" when the window has a cause with two incidents or more; the alerts stay one switch away.
 * A cause is what a model filed the incident under, so the page only says what the data holds.
 */
export function Behind({ o, now }: { o: O; now: Date }) {
  const [alerts, setAlerts] = useState(false);
  const causes = causesOf(o);
  if (!causes.some((c) => c.incidents >= 2)) return <Recurring o={o} now={now} />;
  const swap = (label: string, to: boolean) => <button type="button" className="nj-link" onClick={() => setAlerts(to)}>{label}</button>;
  if (alerts) return <Recurring o={o} now={now} more={swap("Show the causes", false)} />;
  const most = Math.max(...causes.map((c) => c.incidents));
  const without = o.without_cause as number | undefined;
  return (
    <Section title="What is behind them" more={swap("Show the alerts", true)}
      note={causes.length >= CAUSES_MAX ? `the ${CAUSES_MAX} most frequent causes` : `${plural(o.total, "incident", "incidents")}, ${plural(causes.length, "cause", "causes")}`}>
      <Lines>
        {causes.map((c) => (
          <Line key={c.id} to={`/incidents?cause=${c.id}`} title={c.label} sub={plural(c.alerts, "alert", "alerts")}
            fill={<Bar of={most * 1.15} value={c.incidents} />} end={<><span className="nj-sr">last </span><When at={c.last_seen} now={now} /></>} />
        ))}
      </Lines>
      {!!without && <p className="nj-muted">{without === 1 ? "1 has" : `${without} have`} no known cause</p>}
    </Section>
  );
}
