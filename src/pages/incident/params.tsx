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

/** What the agent keeps for people and does not send: the reason and the summary. */
export const KEPT = new Set(["reason", "summary"]);

/** The parameters that are sent, under their title; with none, nothing. */
export function Sent({ params }: { params: R["params"] | null }) {
  const sent = Object.fromEntries(Object.entries(params ?? {}).filter(([k]) => !KEPT.has(k)));
  return Object.keys(sent).length === 0 ? null : <><p>What is sent</p><Params params={sent} /></>;
}
