import { useState } from "react";
import { useSearchParams } from "react-router";
import { useHosts } from "../api/queries";
import { fmtElapsed } from "../lib/format";
import { Fleet, FleetLegend, type Standing } from "../ui/fleet";
import { Live, Page, PageHead, Section } from "../ui/page";
import { Read, SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { Seg } from "../ui/seg";
import { blockMi, byAttention, fleetHeadline, fmtMi, hostTo, memoryHot, MACHINES, otherUnread, standing as standingOf, scopeOf, type Card, type Fleet as FleetData } from "./hosts/facts";
import { HostTable } from "./hosts/HostTable";
import { withNames } from "./hosts/Names";
import { NotRead, UnreadLines } from "./hosts/Panels";

/** Every host as blocks of memory: used and free, all hot when the host is critical about memory, hatched when it sent nothing. */
function blocksOf(cards: Card[], block: number): Standing[] {
  return byAttention(cards).map((c) => {
    const h = c.host;
    const total = h ? Math.max(1, Math.round(h.total_mi / block)) : 0;
    return {
      key: `${c.cluster}/${c.id}`, name: c.name, to: hostTo(c), total, hot: memoryHot(c), unread: !h, muted: !!h?.stale,
      used: h ? Math.min(total, Math.max(0, Math.round((h.total_mi - h.available_mi) / block))) : 0,
      left: !h ? "no report" : h.stale ? `${fmtMi(h.available_mi)} left, ${fmtElapsed(h.age_seconds * 1000)} ago` : `${fmtMi(h.available_mi)} left`,
    };
  });
}

function Switch({ fleet, group }: { fleet: FleetData; group: string | null }) {
  const items = [
    { label: "All", to: "/nodes" },
    ...fleet.clusters.map((g) => ({ label: g.name, to: `/nodes?group=${encodeURIComponent(g.name)}`, key: g.name })),
    ...(fleet.standalone.length ? [{ label: "Machines", to: `/nodes?group=${MACHINES}`, key: MACHINES }] : []),
  ];
  if (items.length < 3) return null;
  return <Seg label="Cluster" items={items.map((i) => ({ label: i.label, to: i.to, current: ("key" in i ? i.key : null) === group }))} />;
}

function Body({ fleet, group, busy, retry }: { fleet: FleetData; group: string | null; busy: boolean; retry: () => void }) {
  const scope = scopeOf(fleet, group);
  const block = blockMi(scope.cards.map((c) => c.host?.total_mi ?? 0));
  const of = (s: ReturnType<typeof standingOf>) => scope.cards.filter((c) => standingOf(c) === s);
  const [need, unread, fine] = [of("look"), of("unread"), of("fine")];
  const silent = scope.groups.filter((g) => !g.reachable);
  const hosts = blocksOf(scope.cards, block);
  return (
    <>
      <Scene title={withNames(fleetHeadline(scope.cards, scope.groups), scope.groups.map((g) => g.name))} foot={hosts.length > 0 ? <FleetLegend block={`${block} Mi`} /> : undefined}>
        {hosts.length > 0 ? <Fleet hosts={hosts} /> : undefined}
      </Scene>
      <Page>
        {need.length > 0 && <Section title="Needs a look"><HostTable label="Hosts that need a look" cards={byAttention(need)} /></Section>}
        {unread.length > 0 && <Section title="Not fully read"><HostTable label="Hosts that were not fully read" cards={unread} /></Section>}
        {fine.length > 0 && <Section title="Fine"><HostTable label="Hosts that are fine" cards={fine} /></Section>}
        {silent.map((g) => <NotRead key={g.name} g={g} busy={busy} onRetry={retry} />)}
        <UnreadLines lines={otherUnread(fleet.unread, scope.groups)} />
      </Page>
    </>
  );
}

/** Every machine the agent watches: what needs a look first, and what could not be read said as plainly as what could. */
export function Hosts() {
  const q = useHosts();
  const group = useSearchParams()[0].get("group");
  const fleet = q.data;
  // The agent keeps an answer for a few seconds, so what "Try now" brings back is not "read just now": it is asked again, and answered at that time.
  const [again, setAgain] = useState(false);
  return (
    <>
      <PageHead crumbs={["Hosts"]} live={fleet && <Live word={again ? "Asked again" : "Read"} at={q.dataUpdatedAt} failed={q.isError} />}>
        {fleet && <Switch fleet={fleet} group={scopeOf(fleet, group).group} />}
      </PageHead>
      <Read query={q} what="The hosts" loading={<SceneBones label="Reading the clusters" />}>
        {(f) => <Body fleet={f} group={group} busy={q.isFetching} retry={() => { setAgain(true); void q.refetch(); }} />}
      </Read>
    </>
  );
}
