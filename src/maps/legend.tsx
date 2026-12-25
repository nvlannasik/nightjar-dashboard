import { cardClass } from "./card-variants";
import type { TopoGraph } from "./topology-graph";

/**
 * What the marks of the map mean, said under it. A swatch is the same element with the same classes as the card it explains
 * (`cardClass`), only smaller, so a restyle cannot leave the key behind. The key holds only what is drawn: a mark that is not
 * there is not explained.
 */
export function MapLegend({ graph }: { graph: TopoGraph }) {
  const key = (kind: "agent" | "outbound", off: boolean, text: string) => (
    <li><span className={`${cardClass({ kind, off })} nj-swatch`} aria-hidden="true" />{text}</li>
  );
  return (
    <ul className="nj-legend">
      {key("agent", false, "this agent")}
      {graph.nodes.some((n) => !n.configured) && key("outbound", true, "not set up")}
      <li>Drag to move, Ctrl or Cmd and the wheel to zoom</li>
    </ul>
  );
}
