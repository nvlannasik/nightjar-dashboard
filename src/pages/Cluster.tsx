import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useHashScroll } from "../lib/useHashScroll";
import { useClusterModel, useClusters, useInventory } from "../api/queries";
import { LinkButton } from "../ui/button";
import { Empty, Read, SceneBones } from "../ui/read";
import { Live, Page, PageHead, Section, Split } from "../ui/page";
import { Perch, Scene } from "../ui/scene";
import { Seg } from "../ui/seg";
import { Connected } from "./cluster/Connected";
import type { Git, Ns } from "../lib/cluster";
import { NamespaceList } from "./cluster/NamespaceList";
import { Night } from "./cluster/Night";
import { pickNamespace } from "./cluster/pick";
import { BareServices, GitAge, Workloads } from "./cluster/Workloads";
import { withNames } from "./hosts/Names";
import type { components } from "../api/schema";

type S = components["schemas"];

/** A cluster nobody knows: the bird sleeps, and the way back is to the cluster the agent has. */
const NoCluster = ({ name, names }: { name: string; names: string[] }) => (
  <Scene title={name ? withNames(`No cluster is called ${name}`, [name]) : "The agent reads no cluster"} lede={names.length ? <>The agent reads: {names.join(", ")}.</> : undefined}
    foot={<LinkButton to="/cluster" kind="primary">Back to the cluster</LinkButton>}>
    <Perch units={[]} label="" bird="asleep" />
  </Scene>
);

/** What the page knows of Git: the model while it is there, "reading" while it is built, "unread" when it never came. */
function gitOf(q: ReturnType<typeof useClusterModel>): Git {
  const model = q.data?.model ?? null;
  return model ? { state: "read", model } : { state: q.waiting ? "reading" : "unread", model: null };
}

function Body({ name, inv, git }: { name: string; inv: S["Inventory"]; git: Git }) {
  const [params] = useSearchParams();
  const { ns, fellBack } = pickNamespace(inv, params.get("ns") || null);
  // A link to a namespace, and to a row of the page: the address's own other parts stay (which cluster, above all).
  const toNs = useCallback((n: string) => { const p = new URLSearchParams(params); p.set("ns", n); return `?${p}`; }, [params]);
  const toRow = useCallback((anchor: string) => `?${params}#${anchor}`, [params]);
  // What arrives by itself is said: Git was being read, and now it is, or it will not be.
  const [seen, setSeen] = useState(git.state);
  const [said, setSaid] = useState("");
  if (git.state !== seen) {
    setSeen(git.state);
    if (seen === "reading") setSaid(git.state === "read" && git.model.snapshot.repo_revision !== null ? "Where each workload is declared in Git is shown now." : "Git was not read.");
  }
  const status = <p className="nj-sr" role="status">{said}</p>;
  // A link to a row of the table (from the picture, the map, "18 more") scrolls to it: the browser does not for a move inside the page.
  useHashScroll(true);
  if (!ns) return <>{status}<Scene title={withNames(`${name}: no namespace was found`, [name])} lede={inv.scanned.complete ? undefined : `The scan stopped after ${inv.scanned.namespaces} namespaces.`} /></>;
  return (
    <>
      {status}
      <Night ns={ns} git={git} to={toRow} />
      <Split side="left">
        <NamespaceList all={inv.namespaces} current={ns.name} to={toNs} />
        <Page>
          {fellBack && <p className="nj-note">There is no namespace called {params.get("ns")} in {name}, so this is {ns.name}.</p>}
          {!inv.scanned.complete && <p className="nj-note">The scan stopped after {inv.scanned.namespaces} namespaces, so some are not listed. One that is missing is not an empty one.</p>}
          <Detail ns={ns} git={git} to={toRow} />
        </Page>
      </Split>
    </>
  );
}

function Detail({ ns, git, to }: { ns: Ns; git: Git; to: (anchor: string) => string }) {
  if (ns.workloads.length === 0 && ns.services.length === 0) return <Empty title="Nothing to show here">No Deployment, StatefulSet, DaemonSet or CronJob, and no Service, is in this namespace.</Empty>;
  const unknowns = git.state === "read" ? git.model.unknowns : [];
  return (
    <>
      <Connected ns={ns} git={git} to={to} />
      {ns.workloads.length > 0 && (
        <Section title="Workloads" id="workloads" note="not ready first">
          <Workloads ns={ns} git={git} />
          <GitAge git={git} />
          {unknowns.length > 0 && <div className="nj-notes"><p className="nj-medium">Not known:</p>{unknowns.map((u, i) => <p key={i}>{u}</p>)}</div>}
        </Section>
      )}
      <BareServices ns={ns} />
    </>
  );
}

function One({ name, list }: { name: string; list: S["ClusterRef"][] }) {
  const inv = useInventory(name);
  const model = useClusterModel(name, inv.data !== undefined);
  // one object while nothing changed: the map is drawn again when what it is made from is a new object, and a reader's drags go with it
  const git = useMemo(() => gitOf(model), [model.data?.model, model.waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHead crumbs={["Cluster"]} live={inv.data && <Live word="Read" at={inv.dataUpdatedAt} failed={inv.isError} />}>
        {list.length > 1 && <Seg label="Cluster" items={list.map((c) => ({ label: c.name, to: `/cluster?cluster=${encodeURIComponent(c.name)}`, current: c.name === name }))} />}
      </PageHead>
      <Read query={inv} what={`The cluster ${name}`} loading={<SceneBones label={`Reading ${name}`} />} notFound={<NoCluster name={name} names={list.map((c) => c.name)} />}>
        {(i) => <Body name={name} inv={i} git={git} />}
      </Read>
    </>
  );
}

/** What runs in a cluster, one namespace at a time, how it is connected, and where in Git each workload is changed. */
export function Cluster() {
  const q = useClusters();
  const wanted = useSearchParams()[0].get("cluster");
  if (q.data === undefined) return <><PageHead crumbs={["Cluster"]} /><Read query={q} what="The clusters">{() => null}</Read></>;
  const list = q.data.items;
  const name = wanted || list.find((c) => c.local)?.name || list[0]?.name;
  if (!name || !list.some((c) => c.name === name)) return <><PageHead crumbs={["Cluster"]} /><NoCluster name={name ? (wanted ?? "") : ""} names={list.map((c) => c.name)} /></>;
  return <One key={name} name={name} list={list} />;
}
