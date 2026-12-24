import { useSearchParams } from "react-router";
import { describe } from "../api/messages";
import { useIncident, useIncidents, useOverview } from "../api/queries";
import { Button } from "../ui/button";
import { Bone, Read } from "../ui/read";
import { Live, Page, PageHead, Columns } from "../ui/page";
import { Seg } from "../ui/seg";
import { useNowAt } from "../lib/useNow";
import { openSentence } from "../lib/words";
import { Decision, MoreWaiting } from "./overview/Decision";
import { Facts } from "./overview/Facts";
import { Recurring, Resolved } from "./overview/Lists";
import { Models } from "./overview/Models";
import { Night } from "./overview/Night";
import { OpenList } from "./overview/OpenList";
import { queue } from "./overview/model";
import { RANGES, DEFAULT_RANGE, parseRange } from "./overview/series";

const rangeTo = (r: string) => (r === DEFAULT_RANGE ? "/" : `/?range=${r}`);

export function Overview() {
  const range = parseRange(useSearchParams()[0].get("range"));
  const ov = useOverview(range);
  // Each read stands alone: one that fails takes away its own part and nothing else.
  const open = useIncidents({ state: "open" }, { live: true });
  const resolved = useIncidents({ state: "resolved" }, { live: true });
  // The open list is one page: when it holds fewer than there are, the ones that wait are asked for by themselves.
  const short = !!open.data && open.data.total > open.data.items.length;
  const needs = useIncidents({ state: "needs_you" }, { live: true, enabled: short });
  const now = useNowAt([...(open.data?.items ?? []), ...(needs.data?.items ?? [])].map((r) => r.progress.until));
  const q = queue(open.data, short ? needs.data : undefined, now);
  const detail = useIncident(q.first?.id ?? 0, q.first !== null);

  const o = ov.data;
  const total = open.data?.total;
  // The age of the oldest read the top of the page rests on, and whether one of them could not be refreshed.
  const reads = [open, ov, ...(short ? [needs] : []), ...(q.first ? [detail] : [])].filter((r) => r.data !== undefined);
  const at = reads.length ? Math.min(...reads.map((r) => r.dataUpdatedAt)) : 0;
  const failed = reads.some((r) => r.isError);
  // No incident ever and no call: the resolved list is of any age, so it settles "ever". While it loads, the page waits as if it were so.
  const quiet = total === 0 && o?.total === 0 && o.tokens.calls === 0;
  const nothing = quiet && (resolved.data ? resolved.data.total === 0 : !resolved.isError);
  const more = Math.max(0, (total ?? 0) - q.rows.length - (q.first ? 1 : 0));

  const recent = (
    <Read query={resolved} what="The resolved incidents" place="section">{(p) => <Resolved rows={p.items} now={now} />}</Read>
  );
  const head = (
    <PageHead crumbs={["Overview"]} live={<Live at={at} failed={failed} />}>
      <Seg label="Time range" items={RANGES.map((r) => ({ label: r, to: rangeTo(r), current: r === range }))} />
    </PageHead>
  );
  if (open.data === undefined) {
    const down = open.isError;
    return (
      <>
        {head}
        <Night o={o} asleep={false}
          title={down ? "The open incidents could not be read." : <><Bone w="min(420px, 80%)" h={34} /><span className="nj-sr" role="status">Loading the open incidents</span></>}
          lede={down ? describe(open.error) : undefined}
          actions={down ? <Button icon="refresh" busy={open.isFetching} onClick={() => void open.refetch()}>Try again</Button> : undefined} />
      </>
    );
  }
  if (nothing) {
    return <>{head}<Night o={undefined} asleep title={openSentence(0, 0)} lede="The agent posts here once it has investigated its first alert." /></>;
  }
  return (
    <>
      {head}
      <Night o={o} asleep={total === 0} title={openSentence(total ?? 0, q.count)} />
      <Page>
        {(q.first || q.rows.length > 0) && (
          <div className="nj-top">
            {q.first && <Decision row={q.first} detail={detail} now={now} />}
            <MoreWaiting n={q.count - 1} />
            <OpenList rows={q.rows} more={more} clusters={open.data.clusters.length > 1} now={now} />
          </div>
        )}
        {o ? (
          <>
            <Facts o={o} />
            <Columns><Recurring o={o} now={now} />{recent}</Columns>
            {o.tokens.calls > 0 && <Models lines={o.tokens.by_backend} />}
          </>
        ) : <><Read query={ov} what="The figures" place="section">{() => null}</Read>{recent}</>}
      </Page>
    </>
  );
}
