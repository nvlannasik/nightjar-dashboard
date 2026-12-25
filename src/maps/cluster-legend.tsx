import { cx } from "../lib/cx";
import type { ClusterGraph, ClusterNode } from "./cluster-graph";

/** The class list of a card; the legend's swatches use it too, so that a swatch is the same element as the card it explains. */
export function clusterCardClass(tone: ClusterNode["tone"], still = false): string {
  const [warn, off, hatch] = [tone === "warn", tone === "off", tone === "hatch"];
  return cx("nj-node", warn && "nj-node--warn", off && "nj-node--off", hatch && "nj-node--hatch", still && "nj-node--still");
}

/** What the marks of the map mean, only those that are drawn, and how the map is held (the stylesheet shows the one that is true). */
export function ClusterLegend({ graph }: { graph: ClusterGraph }) {
  const has = (tone: ClusterNode["tone"]) => graph.nodes.some((n) => n.tone === tone);
  const key = (tone: ClusterNode["tone"], text: string) => <li><span className={`${clusterCardClass(tone, true)} nj-swatch`} aria-hidden="true" />{text}</li>;
  return (
    <ul className="nj-legend">
      {has("warn") && key("warn", "thick border: not ready, or not what Git says")}
      {has("hatch") && key("hatch", "hatched: wants pods, and nobody counted them")}
      {has("off") && key("off", "dashed: not managed by Flux or Helm")}
      <li className="nj-legend__wide">Drag to move, Ctrl and the wheel to zoom</li>
      <li className="nj-legend__narrow">Scroll sideways to see all of it</li>
    </ul>
  );
}
