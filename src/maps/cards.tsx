import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { createContext, use } from "react";
import { Link } from "react-router";
import { cardClass } from "./card-variants";
import { Dense, justDragged } from "./drag";
import { NodeIcon } from "./icons";
import type { Kind } from "./topology-graph";

export type CardData = { kind: Kind; title: string; sub: string | null; icon: string | null; off: boolean };
export type CardNode = Node<CardData, "card">;

/** Which node the page is about and where choosing one goes: kept in context, so that choosing re-draws no node and drops no drag. */
export const Choice = createContext<{ current: string | null; to: (id: string) => string }>({ current: null, to: () => "" });

/**
 * One node: a link to its own address (`?node=`), so a click and Enter both choose it, Back undoes it and the address can be shared.
 * Its text is the record's (a name from a cluster or an operator), so it is only ever text; the ellipsis is the stylesheet's, and the
 * whole name stands in the pane and in the list under the map.
 */
export function Card({ id, data }: NodeProps<CardNode>) {
  const { current, to } = use(Choice);
  const dense = use(Dense);
  const on = current === id;
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Link
        to={to(id)} preventScrollReset tabIndex={dense ? -1 : undefined} draggable={false} className={cardClass({ kind: data.kind, off: data.off, current: on })} aria-current={on ? "true" : undefined}
        onClick={(e) => { if (justDragged()) e.preventDefault(); }}
      >
        <NodeIcon name={data.icon} />
        <span><b translate="no">{data.title}</b>{" "}<small>{data.sub ?? "not set up"}</small></span>
      </Link>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </>
  );
}

export const nodeTypes = { card: Card };
