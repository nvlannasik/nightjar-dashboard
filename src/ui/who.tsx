import type { components } from "../api/schema";
import { Dash } from "./tone";

type P = components["schemas"]["Person"];

const DASHBOARD = "dashboard:";

/** Who, in words. A decision made on the dashboard is stored as `dashboard:<username>`, which is no Slack id. */
export function whoText(p: P): string {
  if (p.id.startsWith(DASHBOARD)) return `${p.name ?? (p.id.slice(DASHBOARD.length) || "somebody")}, on the dashboard`;
  return p.name ?? p.id;
}

/** A Slack id as its name when the lookup had one, the id kept beside it for matching the config. */
export const Who = ({ p }: { p: P | null }) => {
  if (!p) return <Dash />;
  if (p.id.startsWith(DASHBOARD)) return <>{whoText(p)}</>;
  return p.name ? <>{p.name} <span className="nj-muted nj-small" translate="no">{p.id}</span></> : <code translate="no">{p.id}</code>;
};
