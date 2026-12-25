import { Link, useParams } from "react-router";
import { ApiError } from "../api/client";
import { useHarnessGate } from "../api/queries";
import type { components } from "../api/schema";
import { fmtDayShort } from "../lib/format";
import { plural } from "../lib/words";
import { NotHere } from "../ui/nothere";
import { Live, Page, PageHead, Section } from "../ui/page";
import { Empty, Read, SceneBones } from "../ui/read";
import { MAX_BLOCKS, Scene } from "../ui/scene";
import { When } from "../ui/time";
import { useNow } from "../lib/useNow";
import { allSteps, grouped, outcomeWords } from "./harness/gates";
import { Days } from "./harness/Days";
import { KNOWN } from "./harness/words";
import { THREAD_TS, threadHref } from "./memory/threads";

type Event = components["schemas"]["GateEvent"];
const HARNESS = { label: "Harness", to: "/harness" };
const BACK = { to: "/harness", label: "Back to the harness" };
// A check's name is lower case, digits and hyphens; any other address names none, and nothing is asked for it.
const NAME = /^[a-z0-9-]{1,64}$/;
/** The agent keeps the newest 100 events of a check. */
const SHOWN = 100;
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** One check: its days over 30 days and its last decisions, each with the incident and the conversation it was in. */
export const HarnessGate = () => <One key={useParams().gate} name={useParams().gate ?? ""} />;

/** "both" and "all" when every time was in a side investigation, never "2 of them" for that. */
function inSide(n: number, side: number): string {
  if (side < n) return `${side} of them in ${side === 1 ? "a side investigation" : "side investigations"}`;
  return `${n === 2 ? "both" : "all"} in side investigations`;
}

/** What the page says first. A check whose every outcome is a step says "stepped in"; any other counts its decisions, and says so. */
function said(name: string, total: number): { title: string; lede: string } {
  const k = KNOWN[name];
  if (total === 0) return { title: `${k?.title ?? name} made no decision in 30 days`, lede: k?.does ?? "This page has no words for this check." };
  if (k && allSteps(name)) return { title: `${capital(k.said(total))} in 30 days`, lede: `${k.does}.` };
  const decisions = plural(total, "decision", "decisions");
  return k
    ? { title: `${decisions} recorded in 30 days`, lede: `${k.does}. A day's blocks count every outcome it records: what became of a nudge is a decision of its own, and so is a look that left the answer as it was.` }
    : { title: `${decisions} recorded in 30 days`, lede: "This page has no words for this check. Its outcomes are shown as the agent names them." };
}

function Last({ name, events }: { name: string; events: Event[] }) {
  const now = useNow();
  return (
    <ul className="nj-rows">
      {grouped(events).map((g) => {
        const says = g.outcomes.map(([o, n]) => (g.outcomes.length > 1 ? `${n} ${outcomeWords(name, o)}` : outcomeWords(name, o))).join(", ");
        return (
          <li key={`${g.thread}-${g.at}`}>
            <div className="nj-row">
              <span className="nj-row__text">
                <span className="nj-row__title">
                  {g.incident === null ? "A question, no incident" : <Link className="nj-link" to={`/incidents/${g.incident}`}>Incident #{g.incident}</Link>}
                  {g.n > 1 && <>, {g.n} times{g.side > 0 && `, ${inSide(g.n, g.side)}`}</>}
                </span>
                {g.n === 1 && g.side === 1 && <span className="nj-row__sub">in a side investigation</span>}
              </span>
              <span className="nj-dim nj-row__says">{says}{g.detail && <> · <span translate="no">{g.detail}</span></>}</span>
              {THREAD_TS.test(g.thread) && <Link className="nj-link nj-row__go" to={threadHref(g.thread)}>Conversation</Link>}
              <span className="nj-row__time"><When at={g.at} now={now} /></span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function One({ name }: { name: string }) {
  const valid = NAME.test(name);
  const q = useHarnessGate(name, valid);
  // The agent answers 404 for a name that is not on its list; that is the same page as an address that cannot be a name.
  if (!valid || (q.data === undefined && q.error instanceof ApiError && q.error.status === 404)) {
    return <><PageHead crumbs={[HARNESS, "Not found"]} title="Check not found" /><NotHere title="There is no check of that name." back={BACK} /></>;
  }
  const title = KNOWN[name]?.title ?? name;
  return (
    <>
      <PageHead crumbs={[HARNESS, title]} live={q.data && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what="The check" loading={<SceneBones label="Loading the check" />}>
        {(g) => {
          const total = g.daily.reduce((n, d) => n + d.count, 0);
          const s = said(g.name, total);
          const first = g.daily[0]?.day;
          const last = g.daily.at(-1)?.day;
          const top = g.daily.reduce((m, d) => (d.count > m.count ? d : m), { day: "", count: 0 });
          return (
            <>
              <Scene title={<span role="status">{s.title}</span>} lede={s.lede}
                foot={first && last ? <><span>{fmtDayShort(first)}</span>{top.count > 0 && <span className="nj-scene__note">{fmtDayShort(top.day)}: {top.count}</span>}
                  <span className="nj-scene__note">Days are in UTC.{top.count >= MAX_BLOCKS && ` A full column is ${MAX_BLOCKS} or more.`}</span><span>{fmtDayShort(last)}</span></> : undefined} footEnds>
                <Days daily={g.daily} what={allSteps(g.name) ? "Times it stepped in" : "Decisions it made"} />
              </Scene>
              <Page>
                <Section title="The last ones" note={g.events.length >= SHOWN ? `the newest ${SHOWN} of them` : undefined}>
                  {g.events.length === 0
                    ? <Empty title="This check has not recorded a decision yet">It appears here the first time it does.</Empty>
                    : <Last name={g.name} events={g.events} />}
                </Section>
              </Page>
            </>
          );
        }}
      </Read>
    </>
  );
}
