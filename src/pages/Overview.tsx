import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { describe } from "../api/messages";
import { useIncident, useIncidents, useOverview } from "../api/queries";
import { Button } from "../ui/button";
import { Bone, Read } from "../ui/read";
import { Live, Page, PageHead, Columns } from "../ui/page";
import { Seg } from "../ui/seg";
import { useNowAt } from "../lib/useNow";
import { openSentence, QUIET_FOR_MS } from "../lib/words";
import { Decision, MoreWaiting } from "./overview/Decision";
import { Facts } from "./overview/Facts";
import { Behind } from "./overview/Behind";
import { Resolved } from "./overview/Lists";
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
  const rows = [...(open.data?.items ?? []), ...(needs.data?.items ?? [])];
  const now = useNowAt(rows.filter((r) => r.progress.stage === "needs_you").map((r) => r.progress.until), rows.map((r) => r.progress.until));
  // The detail is fresher than the list (up to a minute): the block is about one incident, and when that incident's own
  // detail (read after the lists) says its proposal is no longer open, it is taken out, and the next one that waits is
  // looked at, however many there are. What is taken out is remembered with its `until`: a new proposal shows up again.
  const [decided, setDecided] = useState<ReadonlyMap<number, string | null>>(new Map());
  const q = queue(open.data, short ? needs.data : undefined, now, decided);
  const detail = useIncident(q.first?.id ?? 0, q.first !== null);
  const listedAt = Math.max(open.dataUpdatedAt, short ? needs.dataUpdatedAt : 0);
  if (q.first && detail.data?.id === q.first.id && detail.data.progress.stage !== "needs_you" && detail.dataUpdatedAt >= listedAt) {
    setDecided(new Map(decided).set(q.first.id, q.first.progress.until));
  }
  // Once per incident taken out: the lists are asked again at once, instead of at the next minute.
  const decidedKey = [...decided].map(([id, until]) => `${id}:${until}`).join();
  useEffect(() => {
    if (decidedKey) { void open.refetch(); if (short) void needs.refetch(); }
    // The lists change with every answer; asking again must follow the decisions alone.
  }, [decidedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const o = ov.data;
  // Stable between renders: a new element every second would undo Night's memo while something fails.
  const { refetch: refetchOpen } = open;
  const { refetch: refetchNeeds } = needs;
  const retryOpen = useMemo(() => <Button icon="refresh" busy={open.isFetching} onClick={() => void refetchOpen()}>Try again</Button>, [open.isFetching, refetchOpen]);
  const retryNeeds = useMemo(() => <Button icon="refresh" busy={needs.isFetching} onClick={() => void refetchNeeds()}>Try again</Button>, [needs.isFetching, refetchNeeds]);
  const loadingTitle = useMemo(() => <><Bone w="min(420px, 80%)" h={34} /><span className="nj-sr" role="status">Loading the open incidents</span></>, []);
  const total = open.data?.total;
  // The age of the oldest read the top of the page rests on, and whether one of them could not be refreshed.
  const all = [open, ov, ...(short ? [needs] : []), ...(q.first ? [detail] : [])];
  const reads = all.filter((r) => r.data !== undefined);
  const at = reads.length ? Math.min(...reads.map((r) => r.dataUpdatedAt)) : 0;
  // A read that failed counts, also when it never had data: something the top rests on is missing.
  const failed = all.some((r) => r.isError);
  // The open list is longer than its page: until the rows that wait are known, the page does not say that nothing does.
  const waitsUnknown = short && needs.data === undefined;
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
          title={down ? "The open incidents could not be read." : loadingTitle}
          lede={down ? describe(open.error) : undefined}
          actions={down ? retryOpen : undefined} />
      </>
    );
  }
  // Asleep and all quiet only on a read of the last minutes: an older one (a refresh that keeps failing) says what it knew, with the eye open.
  const age = open.dataUpdatedAt > 0 ? now.getTime() - open.dataUpdatedAt : 0;
  const asleep = age <= QUIET_FOR_MS;
  if (nothing) {
    return <>{head}<Night o={undefined} asleep={asleep} title={openSentence(0, 0, age)} lede="The agent posts here once it has investigated its first alert." /></>;
  }
  return (
    <>
      {head}
      <Night o={o} asleep={total === 0 && asleep} title={openSentence(total ?? 0, waitsUnknown ? 0 : q.count, age)}
        lede={waitsUnknown ? (needs.isError ? "What waits for you could not be read." : "Checking what waits for you.") : undefined}
        actions={waitsUnknown && needs.isError ? retryNeeds : undefined} />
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
            <Columns><Behind o={o} now={now} />{recent}</Columns>
            {o.tokens.calls > 0 && <Models lines={o.tokens.by_backend} />}
          </>
        ) : <><Read query={ov} what="The figures" place="section">{() => null}</Read>{recent}</>}
      </Page>
    </>
  );
}
