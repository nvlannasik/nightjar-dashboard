import { cx } from "../lib/cx";
import type { Kind } from "./topology-graph";

/**
 * The box a card is painted into, by kind: one table, read by the layout and by the stylesheet's numbers alike. dagre needs
 * the size before anything is drawn, so it cannot come from measuring, and a card taller than its box is cut. The width is
 * what the longest title of the real data needs ("Redis (conversation memory)", with its glyph); a longer one is cut with an
 * ellipsis, and its whole name stands in the pane and in the list under the map.
 */
export const SIZE: Record<Kind, { width: number; height: number }> = {
  inbound: { width: 190, height: 48 },
  agent: { width: 190, height: 52 },
  outbound: { width: 264, height: 48 },
  backend: { width: 264, height: 48 },
  queue: { width: 264, height: 48 },
};

/**
 * The class list of a card. The legend's swatches call this too, so a swatch is the same element with the same classes as what
 * it explains and a restyle cannot leave the key behind. State is never colour alone: not set up is dashed as well as quiet,
 * the agent is filled, the chosen one is outlined.
 */
export function cardClass({ kind, off = false, current = false }: { kind: Kind; off?: boolean; current?: boolean }): string {
  const me = kind === "agent";
  return cx("nj-node", me && "nj-node--me", off && "nj-node--off", current && "nj-node--on");
}
