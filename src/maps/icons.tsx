import { Icon, type IconName } from "../ui/icon";

// The icons the agent names a node with ("db", "queue"), and the two kinds of node it does not name, each to one of ours.
// A name this table does not know is a plain box, never a blank square.
const GLYPH: Record<string, IconName> = {
  chat: "thread", bell: "bell", db: "memory", cache: "layers", queue: "queue", plug: "plug", chip: "cpu", agent: "incidents",
};

export const glyph = (name: string | null): IconName => (name !== null && GLYPH[name]) || "box";

/** The glyph of a node: always aria-hidden, the title beside it says what it is. */
export const NodeIcon = ({ name }: { name: string | null }) => <Icon name={glyph(name)} />;
