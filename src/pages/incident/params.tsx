import type { components } from "../../api/schema";

type R = components["schemas"]["Remediation"];

// Written by a model: any JSON. Text only, and a value that is not a string is shown as JSON.
export const show = (v: unknown): string => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v)));

/** Every parameter of a fix, name and value, as text. Nothing is left out and nothing is folded. */
export function Params({ params }: { params: R["params"] | null }) {
  const entries = Object.entries(params ?? {});
  if (entries.length === 0) return null;
  return (
    <dl className="nj-kv" translate="no">
      {entries.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{show(v)}</dd></div>)}
    </dl>
  );
}
