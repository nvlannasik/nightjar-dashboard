import { Link, useSearchParams } from "react-router";
import { useMemoryKeys } from "../api/queries";
import type { components } from "../api/schema";
import { fmtInt } from "../lib/format";
import { PAGE_SIZE } from "../lib/pages";
import { useNow } from "../lib/useNow";
import { Live, Page, PageHead } from "../ui/page";
import { Pager } from "../ui/pager";
import { Bone, Empty, Read, RowBones } from "../ui/read";
import { Row, Rows } from "../ui/rows";
import { Scene } from "../ui/scene";
import { When } from "../ui/time";
import { fixesOf, hasLongName, keyHref, memoryHref, parseMemory, times, toQuery } from "./memory/keys";
import { MemoryFilter } from "./memory/MemoryFilter";

type Page = { items: components["schemas"]["MemoryKey"][]; total: number; has_more: boolean };
/** The agent counts alert keys up to this many and stops. */
const COUNT_CAP = 5000;
const alerts = (n: number) => `${n === 1 ? "alert" : "alerts"}`;

/** What the page says first. Who confirmed what is claimed for the whole list only when the whole list is on this page. */
function said(p: Page, filtered: boolean): { title: string; lede?: string } {
  const capped = p.total >= COUNT_CAP && p.has_more;
  const n = `${fmtInt(p.total)}${capped ? " or more" : ""}`;
  const confirmed = p.items.filter((r) => r.learned > 0).length;
  if (filtered) return { title: p.total === 0 ? "No alert matches" : `${n} ${alerts(p.total)} match${p.total === 1 ? "es" : ""}` };
  if (p.total === 0) return { title: "The agent remembers no alerts" };
  const title = `The agent remembers ${n} ${alerts(p.total)}`;
  const lede = "Before it investigates an alert it reads what happened the last times. What a person confirmed counts most.";
  if (p.has_more || p.items.length < p.total) {
    const of = confirmed === 0 ? `None of the ${p.items.length} on this page has` : `${confirmed} of the ${p.items.length} on this page ${confirmed === 1 ? "has" : "have"}`;
    return { title, lede: p.items.length ? `${of} an answer from a person. ${lede}` : lede };
  }
  return { title: `${title}, ${confirmed === 0 ? "none" : `${fmtInt(confirmed)}`} of them with an answer from a person`, lede };
}

const Fixes = ({ r }: { r: components["schemas"]["MemoryKey"] }) => {
  const f = fixesOf(r);
  if (!f.held && !f.worse && !f.rest) return <span className="nj-row__fact nj-row__fact--wide nj-muted">nothing was tried</span>;
  return (
    <span className="nj-row__fact nj-row__fact--wide">
      {f.held}{f.held && (f.worse || f.rest) ? ", " : ""}
      {f.worse && <span className="nj-bad">{f.worse}</span>}{f.worse && f.rest ? ", " : ""}
      {f.rest && <span className={f.held || f.worse ? "nj-muted" : undefined}>{f.rest}</span>}
    </span>
  );
};

/** What the agent remembers of each alert: how often it investigated, what a person confirmed, what the fixes came to. */
export function AlertMemory() {
  const f = parseMemory(useSearchParams()[0]);
  const long = hasLongName(f);
  const q = useMemoryKeys(toQuery(f), !long);
  const now = useNow();
  const p = q.data;
  // The rows on screen answer the previous request while this one loads: what is said about them is withheld.
  const pending = q.isPlaceholderData;
  const filtered = !!(f.alertname || f.namespace);
  const s = !long && p && !pending ? said(p, filtered) : null;
  return (
    <>
      <PageHead crumbs={["Alert memory"]} live={p && <Live at={q.dataUpdatedAt} failed={q.isError} />}>
        <MemoryFilter f={f} />
      </PageHead>
      <Scene title={long ? "A name is too long to be an alert's or a namespace's" : p ? <span role="status">{s ? s.title : <Bone w="min(420px, 80%)" h={34} />}</span> : "Alert memory"} lede={s?.lede} />
      <Page busy={pending}>
        <Read query={q} what="The remembered alerts" place="section">
          {(page) => pending && page.items.length === 0 ? <RowBones label="Loading the remembered alerts" /> : page.items.length === 0 ? (
            f.page > 1
              ? <Empty title={`Nothing on page ${fmtInt(f.page)}`}>This list holds {fmtInt(page.total)} {alerts(page.total)} in {fmtInt(Math.ceil(page.total / PAGE_SIZE))} {Math.ceil(page.total / PAGE_SIZE) === 1 ? "page" : "pages"}. <Link className="nj-link" to={memoryHref({ ...f, page: 1 })}>Go to the first page</Link>.</Empty>
              : filtered ? <Empty title="Nothing found">Alerts are matched by their whole name. <Link className="nj-link" to="/memory">Clear the filter</Link>.</Empty> : null
          ) : (
            <>
              <Rows>
                {page.items.map((r) => (
                  <Row key={keyHref(r.alertname, r.namespace)} to={keyHref(r.alertname, r.namespace)} title={<span translate="no">{r.alertname}</span>}
                    sub={r.namespace === null ? <span className="nj-muted">no namespace</span> : <span translate="no">{r.namespace}</span>} end={<When at={r.last_seen} now={now} />}>
                    <span className="nj-row__fact nj-dim">investigated {times(r.rcas, Infinity)}</span>
                    <span className="nj-row__fact">{r.learned > 0 ? `${fmtInt(r.learned)} ${r.learned === 1 ? "answer" : "answers"} from a person` : <span className="nj-muted">no answer from a person</span>}</span>
                    <Fixes r={r} />
                  </Row>
                ))}
              </Rows>
              <Pager pending={pending} page={f.page} to={(n) => memoryHref({ ...f, page: n })} noun="alert" rows={page.items.length} total={page.total} capped={page.total >= COUNT_CAP && page.has_more} hasMore={page.has_more} />
            </>
          )}
        </Read>
      </Page>
    </>
  );
}
