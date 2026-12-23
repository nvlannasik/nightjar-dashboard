import { Link, useSearchParams } from "react-router";
import { IconSearch } from "../app/icons";
import { REFRESH_MS, useIncidents, useOpenCount } from "../api/queries";
import { fmtInt, fmtOpen } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Empty, PageHead, Seg } from "../ui/blocks";
import { QueryView } from "../ui/query";
import { FilterForm } from "./incidents/FilterForm";
import { IncidentTable } from "./incidents/IncidentTable";
import { incidentsHref, parseFilters, toApi } from "./incidents/filters";
import type { Filters } from "./incidents/filters";
import { Pager } from "./incidents/Pager";

const plural = (n: number) => (n === 1 ? "" : "s");

/** The one filter with no field, so the one that would be invisible: a reader who followed "Made it worse" lands on a shortened list. */
function Chips({ f }: { f: Filters }) {
  if (!f.verdict) return null;
  return (
    <ul className="chips" aria-label="Active filters">
      <li>
        <span className="chip-key">Verdict</span>{f.verdict}
        <Link to={incidentsHref({ ...f, verdict: null, page: 1 })} aria-label={`Remove the ${f.verdict} verdict filter`}>×</Link>
      </li>
    </ul>
  );
}

export function Incidents() {
  const f = parseFilters(useSearchParams()[0]);
  const filtered = Object.entries(f).some(([k, v]) => k !== "page" && v !== null);
  // Page 1 is live, with any filter: the Overview's tiles lead here with a filter ("Open"), and a
  // list of "firing" rows that ages without the new ones is the worse fault. A background refetch
  // swaps rows in place (placeholderData keeps them while it runs), it is not a page reload.
  // Later pages are not: a reader paging through is working on a fixed query.
  const live = f.page === 1;
  const q = useIncidents(toApi(f), { live });
  const open = useOpenCount();
  const now = useNow();
  const firing = open.data && !open.isError && open.data.count > 0 ? open.data : null;
  // A count that could not be read must not look like none.
  const unread = open.isError;
  const p = q.data;
  // The rows and the total on screen answer the PREVIOUS request while this one loads: the
  // figures about them are withheld, and an old empty answer is not claimed for new filters.
  const pending = q.isPlaceholderData;
  const link = (patch: Partial<Filters>) => incidentsHref({ ...f, ...patch, page: 1 });
  const states: [string, boolean | null][] = [["All", null], ["Firing", false], ["Resolved", true]];

  return (
    <>
      <title>Incidents · Nightjar</title>
      <PageHead eyebrow="Monitor" title="Incidents"
        lede={p && <span role="status">
          {pending ? "Loading…" : <>{fmtInt(p.total)}{p.capped ? "+" : ""} incident{plural(p.total)}{filtered ? ` match${p.total === 1 ? "es" : ""} these filters` : ""}</>}
          {firing && <> · <strong>{fmtOpen(firing)} firing now</strong></>}
          {unread && <> · the number firing now could not be read</>}
        </span>}
        tools={<>
          {live && !q.isError && <span className="page-note live">updates every {REFRESH_MS / 1000}s</span>}
          <Seg label="Incident state" items={states.map(([label, resolved]) => ({
            label, to: link({ resolved }), current: f.resolved === resolved, count: label === "Firing" && firing ? fmtOpen(firing) : undefined,
          }))} />
          {p && p.clusters.length > 0 && (
            <Seg label="Cluster" items={[null, ...p.clusters].map((c) => ({ label: c ?? "All", to: link({ cluster: c }), current: f.cluster === c }))} />
          )}
        </>} />
      {/* One card: the filters are the table's toolbar and the pager its foot. */}
      <section className="card flush" aria-busy={pending || undefined}>
        <FilterForm f={f} filtered={filtered} />
        <Chips f={f} />
        <QueryView query={q}>
          {(page) => pending && page.items.length === 0 ? <p role="status" className="note">Loading…</p> : <>
            <IncidentTable rows={page.items} now={now} showCluster={page.clusters.length > 0}
              empty={f.page > 1
                // Page 1 matched nothing; page 7 outlived the rows it pointed at, and the way out is a link.
                ? <Empty headline={`Nothing on page ${fmtInt(f.page)}.`} icon={<IconSearch />}
                    next={<>This filter matches {fmtInt(page.total)}{page.capped ? "+" : ""} incident{plural(page.total)}. <Link to={link({})}>Go to the first page</Link>.</>} />
                : filtered
                  ? <Empty headline="No incidents match these filters." next="Widen the date range, or clear a filter to see more." icon={<IconSearch />} />
                  : <Empty headline="No incidents yet." next="The agent posts here once it has investigated its first alert." icon={<IconSearch />} />} />
            <Pager pending={pending} f={f} rows={page.items.length} total={page.total} capped={page.capped} hasMore={page.has_more} />
          </>}
        </QueryView>
      </section>
    </>
  );
}
