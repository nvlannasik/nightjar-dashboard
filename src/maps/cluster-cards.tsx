import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { createContext, use } from "react";
import { Link } from "react-router";
import { Icon, type IconName } from "../ui/icon";
import type { ClusterNode, Lane, Link as Target } from "./cluster-graph";
import { clusterCardClass } from "./cluster-legend";
import { Dense, justDragged } from "./drag";

export type ClusterCardData = { lane: Lane; title: string; sub: string; tone: ClusterNode["tone"]; link: Target };
export type ClusterCardNode = Node<ClusterCardData, "cluster">;
export type HeadNode = Node<{ label: string }, "head">;

const ICON: Record<Lane, IconName> = { host: "globe", service: "topology", workload: "box", declared: "git" };

/** Where a card that points at a row of the page goes: the address of the page with that row's id (the page knows its own address). */
export const Where = createContext<(anchor: string) => string>((a) => `#${a}`);

/**
 * One card: the glyph, the name on one line (cut with an ellipsis, whole in the table), what it is under it. A workload and what declares it
 * are links to the workload's row in the table, an address opens in a new tab, and a Service is only a picture of the relation.
 */
export function ClusterCard({ data }: NodeProps<ClusterCardNode>) {
  const to = use(Where);
  const tab = use(Dense) ? -1 : undefined;
  const body = (
    <>
      <Icon name={ICON[data.lane]} />
      <span><b translate="no">{data.title}</b>{" "}<small>{data.sub}</small></span>
    </>
  );
  const l = data.link;
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      {l === null ? <div className={clusterCardClass(data.tone, true)}>{body}</div>
        : "anchor" in l ? <Link to={to(l.anchor)} tabIndex={tab} draggable={false} className={clusterCardClass(data.tone)} onClick={(e) => { if (justDragged()) e.preventDefault(); }}>{body}</Link>
        : <a href={l.href} tabIndex={tab} target="_blank" rel="noopener noreferrer" draggable={false} className={clusterCardClass(data.tone)} onClick={(e) => { if (justDragged()) e.preventDefault(); }}>{body}<span className="nj-sr">, opens in a new tab</span></a>}
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </>
  );
}

/** A lane's name, over it. */
export const LaneHead = ({ data }: NodeProps<HeadNode>) => <span className="nj-colname">{data.label}</span>;

export const clusterNodeTypes = { cluster: ClusterCard, head: LaneHead };
