import { useSearchParams } from "react-router";
import { useMemoryKey } from "../api/queries";
import type { components } from "../api/schema";
import { useNow } from "../lib/useNow";
import { withNames } from "../ui/names";
import { Aside, Live, Page, PageHead, Split } from "../ui/page";
import { Read, SceneBones } from "../ui/read";
import { Kv } from "../ui/rows";
import { Scene } from "../ui/scene";
import { At } from "../ui/time";
import { Concluded, Confirmed, Tried } from "./memory/KeySections";
import { confirms, TIER_LIMIT, times, tooLong } from "./memory/keys";
import { NotHere } from "../ui/nothere";
import { RecallPane } from "./memory/Recall";

type D = components["schemas"]["MemoryKeyDetail"];
const BACK = { to: "/memory", label: "Back to the alert memory" };

/** The sentence of the page: only what the rows say. A tier as long as the agent's bound may hold more than it shows. */
export function headline(d: D): string {
  const where = d.namespace === null ? "with no namespace" : `in ${d.namespace}`;
  if (d.rcas.length === 0 && d.learned.length === 0 && d.remediations.length === 0) return `${d.alertname} ${where}: the agent holds nothing for it`;
  const seen = d.rcas.length === 0 ? "no investigation is stored" : `investigated ${times(d.rcas.length)}`;
  const c = d.learned.filter(confirms).length;
  // A tier as long as the agent's bound may hold more confirmed answers than it shows.
  const confirmed = d.learned.length === 0 ? "not confirmed by a person"
    : c === 0 ? (d.learned.length >= TIER_LIMIT ? `none of the newest ${TIER_LIMIT} answers from a person confirms a cause` : "answered by a person, no cause confirmed")
    : d.learned.length >= TIER_LIMIT && c < TIER_LIMIT ? `confirmed at least ${times(c)}` : `confirmed ${times(c)}`;
  return `${d.alertname} ${where}: ${seen}, ${confirmed}`;
}

const dayOf = (rows: D["rcas"], pick: (a: number, b: number) => number): string | null =>
  rows.length === 0 ? null : rows.map((r) => r.created_at).reduce((a, b) => (pick(Date.parse(a), Date.parse(b)) === Date.parse(a) ? a : b));

function Pane({ d, now }: { d: D; now: Date }) {
  const first = dayOf(d.rcas, Math.min);
  const last = dayOf(d.rcas, Math.max);
  const unknown = <span className="nj-muted">not known</span>;
  return (
    <Aside label="What the model reads">
      <RecallPane recall={d.recall} anyNamespace={d.namespace === null} />
      <Kv rows={[
        ["Namespace", d.namespace === null ? <span className="nj-muted">none</span> : <span translate="no">{d.namespace}</span>],
        ["Investigated", d.rcas.length === 0 ? "no investigation stored" : times(d.rcas.length)],
        // The rows are the newest ones: with a full tier the first of them is not the first seen.
        ["First seen", first ? <>{<At at={first} now={now} />}{d.rcas.length >= TIER_LIMIT ? " or earlier" : ""}</> : unknown],
        ["Last seen", last ? <At at={last} now={now} /> : unknown],
      ]} />
    </Aside>
  );
}

/** Everything the agent holds for one alert key: what a person confirmed, what was tried, what it concluded, and the text the model reads. */
export function AlertKey() {
  const [p] = useSearchParams();
  const name = p.get("name");
  const ns = p.get("ns");
  // A key has a name; a namespace, when there is one, is not empty (an absent `ns` is the key with none).
  const valid = !!name && !tooLong(name) && (ns === null || (ns !== "" && !tooLong(ns)));
  return <One key={`${name}\u0000${ns}`} name={name ?? ""} ns={ns} valid={valid} />;
}

function One({ name, ns, valid }: { name: string; ns: string | null; valid: boolean }) {
  const q = useMemoryKey(name, ns, valid);
  const now = useNow();
  const d = q.data;
  const label = d ? headline(d) : name;
  if (!valid) {
    return <><PageHead crumbs={[{ label: "Alert memory", to: "/memory" }, "No alert"]} /><NotHere title="There is no alert to show at this address." back={BACK} /></>;
  }
  return (
    <>
      <PageHead crumbs={[{ label: "Alert memory", to: "/memory" }, name]} title={d ? `${d.alertname}${d.namespace === null ? "" : ` in ${d.namespace}`}` : name} live={d && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what="The alert's memory" loading={<SceneBones label="Loading the alert's memory" />}>
        {(k) => (
          <>
            <Scene title={withNames(label, [k.alertname, k.namespace])} />
            <Split side="right">
              <Page>
                <Confirmed rows={k.learned} now={now} />
                <Tried rows={k.remediations} now={now} />
                <Concluded rows={k.rcas} now={now} />
              </Page>
              <Pane d={k} now={now} />
            </Split>
          </>
        )}
      </Read>
    </>
  );
}
