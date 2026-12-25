import type { components } from "../../api/schema";

type Capability = components["schemas"]["Capability"];
export type Tool = components["schemas"]["CapabilityTool"];
export type Family = { name: string; label: string; tools: Tool[]; reads: number; writes: number };

// The agent groups tools by the prefix before the first underscore (topology/tools.go Families), and puts the five it adds
// itself under "agent". A name this table does not know is shown as it came.
const LABEL: Record<string, string> = { k8s: "Kubernetes", agent: "The agent's own" };
export const labelOf = (name: string): string => LABEL[name] ?? (name.charAt(0).toUpperCase() + name.slice(1));

export const familiesOf = (caps: Capability[]): Family[] => caps.map((c) => {
  const writes = c.tools.filter((t) => t.write).length;
  return { name: c.name, label: labelOf(c.name), tools: c.tools, reads: c.tools.length - writes, writes };
});

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** How a family splits: what it only reads, and what changes something ("2 read, 1 changes"). */
export const split = (f: Family): string => {
  if (f.writes === 0) return "read only";
  const change = `${f.writes} ${f.writes === 1 ? "changes" : "change"}`;
  return f.reads === 0 ? change : `${f.reads} read, ${change}`;
};
export const size = (f: Family): string => plural(f.tools.length, "tool", "tools");

/** The line over the families: how many tools, and how many of them can change something. */
export function toolsNote(fs: Family[]): string {
  const all = fs.reduce((n, f) => n + f.tools.length, 0);
  const writes = fs.reduce((n, f) => n + f.writes, 0);
  return `${plural(all, "tool", "tools")}, ${writes === 0 ? "all read only" : `${writes} can change something`}`;
}

const withTools = (f: Family, tools: Tool[]): Family => {
  const writes = tools.filter((t) => t.write).length;
  return { ...f, tools, writes, reads: tools.length - writes };
};

/** What a search says aloud: "3 tools match, 1 can change something." */
export function matchNote(fs: Family[]): string {
  const all = fs.reduce((n, f) => n + f.tools.length, 0);
  const writes = fs.reduce((n, f) => n + f.writes, 0);
  return `${plural(all, "tool", "tools")} ${all === 1 ? "matches" : "match"}, ${writes === 0 ? "all read only" : `${writes} can change something`}.`;
}

/** What matches a search, as the families it leaves: one whose name matches keeps all its tools, any other only the tools whose name or sentence does. */
export function find(fs: Family[], query: string): Family[] {
  const q = query.trim().toLowerCase();
  if (!q) return fs;
  return fs.flatMap((f) => {
    if (`${f.name} ${f.label}`.toLowerCase().includes(q)) return [f];
    const tools = f.tools.filter((t) => `${t.name} ${t.summary ?? ""}`.toLowerCase().includes(q));
    return tools.length ? [withTools(f, tools)] : [];
  });
}
