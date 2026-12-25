import { useParams } from "react-router";
import { useHost } from "../api/queries";
import type { components } from "../api/schema";
import { fmtWhen } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Events } from "../ui/events";
import { Live, Page, PageHead, Section, Split } from "../ui/page";
import { Read, SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { Week, type WeekPoint } from "../ui/week";
import { doneOf, nothingHere, silenceNow } from "./hosts/done";
import { fmtMi, noAgentFlag, reasonsOf, type Card } from "./hosts/facts";
import { withNames } from "./hosts/Names";
import { NotFoundHere } from "./hosts/NotFoundHere";
import { Pane } from "./hosts/Pane";
import { UnreadLines } from "./hosts/Panels";
import { Usage } from "./hosts/Usage";

type History = components["schemas"]["HostHistory"] | null;
const EVICT_MI = 100;

/** The one sentence of the page, only as far as the card knows. `read` is when the data came. */
export function hostHeadline(c: Card, read: number): string {
  const h = c.host;
  // "Never" only where the agent says no host agent reports from it; without that flag the report was not readable, which is not the same.
  if (!h) return c.agent ? `${c.name} has a host agent that sends no snapshot` : `${c.name} ${noAgentFlag(c) ? "has never reported" : "has no report that could be read"}${c.k8s ? ", Kubernetes knows it" : ""}`;
  if (!h.stale) return `${c.name} has ${fmtMi(h.available_mi)} left of ${fmtMi(h.total_mi)}`;
  const since = fmtWhen(new Date(read - h.age_seconds * 1000).toISOString(), new Date(read));
  return `${c.name} has not reported since ${/^(Today|Yesterday)/.test(since) ? since.charAt(0).toLowerCase() + since.slice(1) : since}`;
}

/** What its pods may use and use, and, on a Kubernetes node only, what MemoryPressure means. */
export function hostLede(c: Card): string | undefined {
  const p = c.pods;
  const old = c.host?.stale ? `Its last report said ${fmtMi(c.host.available_mi)} left of ${fmtMi(c.host.total_mi)}. ` : "";
  if (!c.k8s) return old.trim() || undefined;
  const mine = p ? `Its pods may use ${fmtMi(p.allocatable_mi)} and use ${fmtMi(p.working_set_mi)}. Kubernetes reports MemoryPressure when less than ${EVICT_MI} Mi of that is left, whatever the machine itself has free.`
    : `Kubernetes did not say what its pods use. It reports MemoryPressure when less than ${EVICT_MI} Mi is left to them, whatever the machine itself has free.`;
  return old + mine;
}

const dateOf = (iso: string, now: Date) => fmtWhen(iso, now);
const TICKS = [0, 8, 16, 24];

function weekOf(c: Card, history: History, now: Date) {
  const lowest = history?.lowest ?? [];
  const seen = lowest.flatMap((b) => (b.mi === null ? [] : [b.mi]));
  if (!history || seen.length === 0) return null;
  const points: WeekPoint[] = lowest.map((b) => ({ value: b.mi, read: `Until ${dateOf(b.at, now)}: ${b.mi === null ? "no report" : `${fmtMi(b.mi)} left at the lowest`}` }));
  const silent = lowest.filter((b) => b.mi === null).length;
  const label = `Lowest free memory of ${c.name} in every six hours for seven days, between ${fmtMi(Math.min(...seen))} and ${fmtMi(Math.max(...seen))}.${silent ? ` No report in ${silent} of the ${lowest.length} periods.` : ""} Use the arrow keys to read it point by point.`;
  const mark = c.k8s ? { value: EVICT_MI, text: `under ${EVICT_MI} Mi the host is critical` } : undefined;
  // A date stands under its own point, whatever the number of points; the last is "Now", so a date within three points of it is left out.
  const n = lowest.length;
  const dates = [...TICKS.filter((i) => i < n && n - 1 - i >= 3).map((i) => ({ text: new Date(lowest[i]!.at).toLocaleDateString("en-US", { month: "short", day: "numeric" }), at: n < 2 ? 0 : (i / (n - 1)) * 100 })), { text: "Now", at: 100 }];
  return { points, label, mark, dates, table: { caption: `Lowest free memory of ${c.name}, per six hours`, head: ["Until", "Lowest memory left"] as [string, string], rows: lowest.map((b): [string, string] => [dateOf(b.at, now), b.mi === null ? "no report" : fmtMi(b.mi)]) } };
}

function noWeek(history: History): string {
  if (history === null) return "The history of this host could not be read.";
  if (history.lowest.length === 0) return "No history yet: a point is kept every 5 minutes for 7 days once the host reports.";
  return "Nothing was reported in the last seven days.";
}

function Body({ d, read, now }: { d: { host: Card; history: History; actions: components["schemas"]["HostAction"][]; unread: string[] }; read: number; now: Date }) {
  const c = d.host;
  const week = weekOf(c, d.history, now);
  const done = doneOf(d.actions, d.history?.gaps ?? [], now, c.host?.stale ? [silenceNow(c.host.age_seconds, read, now)] : []);
  const why = reasonsOf(c);
  const lede = hostLede(c);
  return (
    <>
      <Scene title={withNames(hostHeadline(c, read), [c.name])} lede={why.length > 0 ? <>{why.join(" ")}{lede && <> {lede}</>}</> : lede}
        foot={week ? <span className="nj-weekdates" aria-hidden="true">{week.dates.map((t) => <span key={t.text} style={{ left: `${t.at}%` }}>{t.text}</span>)}</span> : <span className="nj-scene__note">{noWeek(d.history)}</span>}>
        {week ? <Week points={week.points} label={week.label} mark={week.mark} table={week.table} /> : undefined}
      </Scene>
      <Split side="right">
        <Page>
          <Usage c={c} />
          <Section title="What happened here" id="actions">
            {done.length > 0 ? <Events items={done} /> : <p className="nj-muted">{nothingHere(!d.unread.some((u) => u.startsWith("host actions:")), d.history !== null)}</p>}
          </Section>
          <UnreadLines lines={d.unread} />
        </Page>
        <Pane c={c} history={d.history} />
      </Split>
    </>
  );
}

/** One host with its week: how much memory it has left, what uses it, what was done to it. */
export const Host = () => <One key={useParams().host} id={useParams().host ?? ""} />;

function One({ id }: { id: string }) {
  const q = useHost(id);
  const now = useNow();
  const c = q.data?.host;
  return (
    <>
      <PageHead crumbs={[{ label: "Hosts", to: "/nodes" }, c?.name ?? id]} live={c && <Live word="Read" at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what="The host" loading={<SceneBones label="Reading the host" />} notFound={<NotFoundHere what={`There is no host called ${id}.`} name={id} />}>
        {(d) => <Body d={d} read={q.dataUpdatedAt} now={now} />}
      </Read>
    </>
  );
}
