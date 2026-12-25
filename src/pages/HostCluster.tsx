import { useState } from "react";
import { useParams } from "react-router";
import { useClusterHosts } from "../api/queries";
import { Button } from "../ui/button";
import { Live, Page, PageHead, Section } from "../ui/page";
import { Read, SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../ui/table";
import { NotFoundHere } from "./hosts/NotFoundHere";
import { Budget, leaseWord } from "./hosts/Budget";
import { Disk, HostName } from "./hosts/HostTable";
import { saysNoReport } from "../lib/hosts";
import { fmtMi, k8sWords, notAsked, reasonWords, type Card, type Group } from "./hosts/facts";
import { UnreadLines } from "./hosts/Panels";
import { fmtElapsed } from "../lib/format";
import { andList as list, cap, count } from "../lib/words";
import { withNames } from "./hosts/Names";

const lower = (n: number) => count(n).toLowerCase();

/** The head: the host with the least room on the control plane, and what it carries. Only what the cards say. */
export function headline(g: Group): string {
  if (!g.reachable) return notAsked(g) ? `The agent has no connection to ${g.name}` : `${g.name} did not answer`;
  const planes = g.cards.filter((c) => c.control_plane);
  const known = planes.filter((c) => c.host && !c.host.stale);
  // No plane has a report, and no flag says why: the rows were not read.
  if (planes.length > 0 && planes.every((c) => !c.host && !saysNoReport(c))) return `The memory of ${g.name}'s control plane could not be read`;
  if (g.cards.length === 0) return `No node of ${g.name} is known`;
  if (known.length === 0) return planes.length === 0 ? `${g.name} has ${lower(g.cards.length)} ${g.cards.length === 1 ? "node" : "nodes"} and none is known as a control plane` : `No control plane node of ${g.name} reports its memory now`;
  const least = known.reduce((a, b) => (b.host!.available_mi < a.host!.available_mi ? b : a));
  const left = fmtMi(least.host!.available_mi);
  const held = g.holders.filter((h) => h.node === least.name);
  if (held.length * 2 > g.holders.length && g.holders.length > 1) return `${least.name} carries most of the control plane and has ${left} left`;
  if (held.length > 0) return `${least.name} holds the ${list(held.map((h) => leaseWord(h.label)))} and has ${left} left`;
  if (planes.length === 1) return `${least.name} runs the control plane and has ${left} left`;
  // "The least" is a claim about all of them: with one not read, it is about those that were.
  return known.length === planes.length ? `${least.name} has the least memory left, ${left}` : `${least.name} has the least memory left of those that reported, ${left}`;
}

/** Who holds which role: "The controller manager and the API address sit on node-b, the scheduler on node-a." */
export function holdersLede(g: Group): string | null {
  if (g.holders.length === 0) return null;
  const by = new Map<string, string[]>();
  for (const h of g.holders) by.set(h.node, [...(by.get(h.node) ?? []), leaseWord(h.label)]);
  const parts = [...by].sort((a, b) => b[1].length - a[1].length).map(([node, roles], i) => {
    const what = list(roles.map((r) => `the ${r}`));
    const text = i === 0 ? cap(what) : what;
    return `${text} ${i === 0 ? (roles.length > 1 ? "sit on" : "sits on") : "on"} ${node}`;
  });
  return `${parts.join(", ")}. They move by themselves, and the memory moves with them.`;
}

function Nodes({ g }: { g: Group }) {
  const cols = ["Node", "Pods", "Room for pods", "Memory left", "Disk", "Kubernetes says"];
  const none = <span className="nj-muted">no report</span>;
  const alarm = (on: boolean) => (on ? "nj-bad nj-medium" : undefined);
  const room = (c: Card) => {
    if (!c.pods) return <span className="nj-muted">not read</span>;
    const cls = alarm(c.pods.tone === "critical");
    return <span className={cls}>{fmtMi(c.pods.headroom_mi)}</span>;
  };
  const says = (c: Card) => {
    const cls = alarm(!!c.k8s && (c.k8s.pressure.length > 0 || c.k8s.ready !== "True"));
    return <span className={cls}>{k8sWords(c, g.reachable)}</span>;
  };
  const left = (c: Card) => {
    if (!c.host) return none;
    // An old snapshot is shown as old: muted, with its age, as on the Hosts page.
    if (c.host.stale) return <><span className="nj-muted">{fmtMi(c.host.available_mi)}</span> <small className="nj-muted">as it was {fmtElapsed(c.host.age_seconds * 1000)} ago</small></>;
    return <span className={alarm(c.host.available_mi < 100)}>{fmtMi(c.host.available_mi)}</span>;
  };
  return (
    <Table label="Nodes">
      <TableHeader><TableRow>{cols.map((n, i) => <TableHead key={n} num={i > 0 && i < 4}>{n}</TableHead>)}</TableRow></TableHeader>
      <TableBody>
        {g.cards.map((c) => (
          <TableRow key={c.id}>
            <TableRowHead><HostName c={c} /></TableRowHead>
            <TableCell label="Pods" num>{c.pods ? c.pods.count : <span className="nj-muted">not read</span>}</TableCell>
            <TableCell label="Room for pods" num>{room(c)}</TableCell>
            <TableCell label="Memory left" num>{left(c)}</TableCell>
            <TableCell label="Disk"><Disk c={c} /></TableCell>
            <TableCell label="Kubernetes says">{says(c)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Body({ g, unread, busy, retry }: { g: Group; unread: string[]; busy: boolean; retry: () => void }) {
  const planes = g.cards.filter((c) => c.control_plane);
  const lede = g.reachable ? holdersLede(g)
    : `${reasonWords(g)} ${g.cards.length > 0 ? "What the host agents report is below." : "No host agent reports from it either."}`;
  return (
    <>
      <Scene title={withNames(headline(g), [g.name, ...g.cards.map((c) => c.name)])} lede={lede ? withNames(lede, [...g.cards.map((c) => c.name), ...g.holders.map((h) => h.node)]) : undefined} actions={!g.reachable && !notAsked(g) ? <Button busy={busy} onClick={retry}>Try now</Button> : undefined} />
      <Page>
        {planes.length > 0 && <Section title="Where the control plane's memory goes" note="drawn to one scale"><Budget g={g} planes={planes} /></Section>}
        {g.cards.length > 0 && <Section title="Nodes"><Nodes g={g} /></Section>}
        <UnreadLines lines={unread.filter((u) => u !== `${g.name}: ${g.note}`)} />
      </Page>
    </>
  );
}

/** One cluster: who carries the control plane and how its memory is spent, then every node. */
export const HostCluster = () => <Cluster key={useParams().cluster} cluster={useParams().cluster ?? ""} />;

function Cluster({ cluster }: { cluster: string }) {
  const q = useClusterHosts(cluster);
  const g = q.data?.group;
  const [again, setAgain] = useState(false);
  return (
    <>
      <PageHead crumbs={[{ label: "Hosts", to: "/nodes" }, cluster]} live={g && <Live word={again ? "Asked again" : "Read"} at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what="The cluster" loading={<SceneBones label="Reading the cluster" />} notFound={<NotFoundHere what={`There is no cluster called ${cluster}.`} name={cluster} />}>
        {(d) => <Body key={d.group.name} g={d.group} unread={d.unread} busy={q.isFetching} retry={() => { setAgain(true); void q.refetch(); }} />}
      </Read>
    </>
  );
}
