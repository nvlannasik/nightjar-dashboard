import { Link } from "react-router";
import { cx } from "../lib/cx";

/** One host standing on the branch: blocks of memory, `used` of `total`. `unread`: nothing was reported, so there is no size to draw. */
export type Standing = {
  key: string; name: string; to: string; used: number; total: number; hot: boolean; unread: boolean; muted: boolean; left: string;
};

type Unit = "hot" | "used" | "free" | "unread";
// A host that sent nothing has no size: a short hatched stub stands for it, one row of blocks.
const STUB = 4;

const unitsOf = (h: Standing): Unit[] =>
  h.unread ? Array.from({ length: STUB }, (): Unit => "unread")
    : Array.from({ length: h.total }, (_, i): Unit => (h.hot ? "hot" : i < h.used ? "used" : "free"));

/**
 * Hosts standing on the branch, each as blocks of memory (used and free), its name and what is left under it. The drawing is
 * for the eye (`aria-hidden`): the names under it, with what is left, say all of it, and each is a way to the host.
 */
export function Fleet({ hosts }: { hosts: Standing[] }) {
  const n = { "--n": hosts.length } as React.CSSProperties;
  return (
    <div className="nj-fleet">
      <div style={n}>
        <div className="nj-stand" aria-hidden="true">
          {hosts.map((h) => (
            <span key={h.key} data-off={h.unread || h.muted ? "" : undefined}>{unitsOf(h).map((u, i) => <i key={i} data-unit={u} />)}</span>
          ))}
        </div>
        <div className="nj-branch" aria-hidden="true" />
        <ol className="nj-names">
          {hosts.map((h) => (
            <li key={h.key} data-tone={h.hot ? "hot" : h.unread || h.muted ? "unread" : undefined}>
              <Link to={h.to} aria-label={`${h.name}, ${h.left}`}><b translate="no">{h.name}</b><small className={cx(h.unread && "nj-muted")}>{h.left}</small></Link>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** What the blocks and their colours mean; `block` says how much one block is. */
export const FleetLegend = ({ block }: { block: string }) => (
  <ul className="nj-legend">
    <li><i data-unit="used" />in use, one block is {block}</li><li><i data-unit="hot" />almost full</li><li><i data-unit="free" />free</li><li><i data-unit="unread" />no report</li>
  </ul>
);
