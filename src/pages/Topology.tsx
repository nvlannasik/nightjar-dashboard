import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { useTopology } from "../api/queries";
import { LazyMap } from "../maps/Lazy";
import { MapLegend } from "../maps/legend";
import { MCP_ID, buildGraph, type Topology as Wiring, type TopoNode } from "../maps/topology-graph";
import { Icon } from "../ui/icon";
import { Live, Page, PageHead, Section, Split } from "../ui/page";
import { Read, SceneBones } from "../ui/read";
import { Row, Rows } from "../ui/rows";
import { Scene } from "../ui/scene";
import { headline, paneOf } from "./topology/facts";
import { glyph } from "../maps/icons";
import { NodePane } from "./topology/NodePane";
import { Tools } from "./topology/Tools";
import { familiesOf, toolsNote } from "./topology/tools";

// What a node is to the page, for the line at the end of its row in the list under the map.
const ROLE = { inbound: "calls it", agent: "this agent", outbound: "needs", backend: "backend", queue: "queue" } as const;

/** Every node of the map as a row, so that the map is never the only place: for a screen reader, for the phone, and for a keyboard. */
function Everything({ nodes, current, to }: { nodes: TopoNode[]; current: string; to: (id: string) => string }) {
  return (
    <Section title="Everything on the map">
      <Rows>
        {nodes.map((n) => (
          <Row key={n.id} to={to(n.id)} lead={<Icon name={glyph(n.icon)} />} title={<span translate="no">{n.title}</span>} sub={n.sub ?? "not set up"} end={ROLE[n.kind]} current={n.id === current} />
        ))}
      </Rows>
    </Section>
  );
}

function Body({ t }: { t: Wiring }) {
  const [params, setParams] = useSearchParams();
  const g = useMemo(() => buildGraph(t), [t]);
  const families = useMemo(() => familiesOf(t.capabilities), [t]);
  // The tool server is chosen until a node is: an address that names one that is not on the map (a backend since renamed) falls back to it.
  const chosen = g.nodes.find((n) => n.id === params.get("node")) ?? g.nodes.find((n) => n.id === MCP_ID) ?? g.nodes[0]!;
  const to = useMemo(() => (id: string) => { const p = new URLSearchParams(params); p.set("node", id); return `?${p}`; }, [params]);
  const query = params.get("tool") ?? "";
  const onQuery = (q: string) => setParams((p) => { const n = new URLSearchParams(p); if (q) n.set("tool", q); else n.delete("tool"); n.delete("family"); return n; }, { replace: true });
  return (
    <>
      <Scene
        title={headline(g, t.tools_error)} foot={<MapLegend graph={g} />}
        lede={t.registry_error !== null && <>The list of LLM backends could not be read: {t.registry_error}</>}
      >
        <LazyMap load={() => import("../maps/TopologyMap")} props={{ graph: g, current: chosen.id, to }} what="What it shows is listed below." />
      </Scene>
      <Split side="right">
        <Page>
          <Section title="What it can read and change" note={t.tools_error === null && families.length > 0 ? toolsNote(families) : undefined}>
            <Tools families={families} error={t.tools_error} query={query} open={params.get("family")} onQuery={onQuery} />
          </Section>
          <Everything nodes={g.nodes} current={chosen.id} to={to} />
        </Page>
        <NodePane pane={paneOf(chosen, t, g)} />
      </Split>
    </>
  );
}

/** What the agent is connected to: a map of it from its own settings, with every tool it can read and change under it. */
export function Topology() {
  const q = useTopology();
  return (
    <>
      <PageHead crumbs={["Topology"]} live={q.data && <Live word="Read" at={q.dataUpdatedAt} failed={q.isError} />}>
        <span className="nj-muted nj-small">from its own settings, nothing is probed</span>
      </PageHead>
      <Read query={q} what="The topology" loading={<SceneBones label="Reading the wiring" />}>
        {(t) => <Body t={t} />}
      </Read>
    </>
  );
}
