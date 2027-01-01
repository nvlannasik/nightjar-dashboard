import { Link, useSearchParams } from "react-router";
import { useIncidents, useOpenCount } from "../api/queries";
import { fmtInt } from "../lib/format";
import { useChanged } from "../lib/useChanged";
import { useNow } from "../lib/useNow";
import { Live, Page, PageHead, Split } from "../ui/page";
import { Bone, Empty, Read, RowBones } from "../ui/read";
import { Pager } from "../ui/pager";
import { Scene } from "../ui/scene";
import { Seg } from "../ui/seg";
import { FilterBar } from "./incidents/FilterBar";
import { IncidentRows } from "./incidents/IncidentRows";
import { Preview } from "./incidents/Preview";
import { incidentsHref, parseFilters, toApi, toSearch } from "./incidents/filters";
import type { Filters } from "./incidents/filters";
import { chipsOf } from "./incidents/suggest";
import { headline } from "./incidents/headline";
import { usePointed, useWide } from "./incidents/useList";

const plural = (n: number) => (n === 1 ? "" : "s");
const STATES: [string, boolean | null][] = [["Open", false], ["Resolved", true], ["All", null]];

export function Incidents() {
  const f = parseFilters(useSearchParams()[0]);
  // Page 1 is live, with any filter: the Overview leads here with a filter ("Open"), and a list of "open" rows that
  // ages without the new ones is the worse fault. A background refetch swaps rows in place (placeholderData keeps
  // them while it runs), it is not a page reload. Later pages are not: a reader paging through works on a fixed query.
  const live = f.page === 1;
  const q = useIncidents(toApi(f), { live });
  const open = useOpenCount();
  const now = useNow();
  const wide = useWide();
  const p = q.data;
  // The rows and the total on screen answer the PREVIOUS request while this one loads: the figures about them
  // are withheld, and an old empty answer is not claimed for new filters.
  const pending = q.isPlaceholderData;
  const changed = useChanged(p?.items ?? [], toSearch(f), pending || !p, live);
  const [pointed, point, leave] = usePointed(p?.items.map((r) => r.id) ?? []);
  const link = (patch: Partial<Filters>) => incidentsHref({ ...f, ...patch, page: 1 });
  const said = p && !pending ? headline(f, p, open.isError ? null : open.data, now) : null;
  // The causes of the rows at hand: where a label for the chip and the suggestions come from (an older agent sends none).
  const causes = [...new Map((p?.items ?? []).flatMap((r) => (r.cause ? [[r.cause.id, r.cause] as const] : []))).values()];
  const shown = p?.items.find((r) => r.id === pointed);

  return (
    <>
      <PageHead crumbs={["Incidents"]} live={live && p ? <Live at={q.dataUpdatedAt} failed={q.isError} /> : undefined}>
        <FilterBar f={f} clusters={p?.clusters ?? []} causes={causes} now={now} />
        <Seg label="State" items={STATES.map(([label, resolved]) => ({ label, to: link({ resolved }), current: f.resolved === resolved }))} />
        {p && p.clusters.length > 1 && (
          <Seg label="Cluster" items={[null, ...p.clusters].map((c) => ({ label: c ?? "All", to: link({ cluster: c }), current: f.cluster === c }))} />
        )}
      </PageHead>
      {/* The sentence is the page's heading and its announcement: what a changed filter finds is said once, when it is there. */}
      <Scene title={p ? <span role="status">{said ? said.title : <Bone w="min(420px, 80%)" h={34} />}</span> : "Incidents"} lede={said?.lede} />
      <Split side="preview">
        <Page busy={pending}>
          <Read query={q} what="The incidents" place="section">
            {(page) => pending && page.items.length === 0 ? <RowBones label="Loading the incidents" /> : page.items.length === 0 ? (
              f.page > 1
                // Page 1 matched nothing; page 7 outlived the rows it pointed at, and the way out is a link.
                ? <Empty title={`Nothing on page ${fmtInt(f.page)}`}>This filter matches {fmtInt(page.total)}{page.capped ? "+" : ""} incident{plural(page.total)}. <Link className="nj-link" to={link({})}>Go to the first page</Link>.</Empty>
                : chipsOf(f, now, causes).length > 0 ? <Empty title="Nothing found">Widen the days, or take a filter away.</Empty> : null
            ) : (
              <>
                <IncidentRows rows={page.items} now={now} clusters={page.clusters.length > 1} changed={changed} current={wide ? pointed : undefined} onPoint={point} onLeave={leave} />
                <Pager pending={pending} page={f.page} to={(n) => incidentsHref({ ...f, page: n })} noun="incident" rows={page.items.length} total={page.total} capped={page.capped} hasMore={page.has_more} />
              </>
            )}
          </Read>
        </Page>
        {wide && shown && <Preview key={shown.id} row={shown} now={now} />}
      </Split>
    </>
  );
}
