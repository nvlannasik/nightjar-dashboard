import type { components } from "../api/schema";

type P = components["schemas"]["Person"];

const DASHBOARD = "dashboard:";

export const onDashboard = (p: P): boolean => p.id.startsWith(DASHBOARD);

/** The name alone: a decision made on the dashboard is stored as `dashboard:<username>`, which is no Slack id. */
export const whoName = (p: P): string => (onDashboard(p) ? p.name ?? (p.id.slice(DASHBOARD.length) || "somebody") : p.name ?? p.id);

/** Who, in words, for a line of its own ("alice, on the dashboard"); a sentence takes `whoName` and puts `on the dashboard` after its verb. */
export const whoText = (p: P): string => (onDashboard(p) ? `${whoName(p)}, on the dashboard` : whoName(p));

/** A Slack id as its name when the lookup had one, the id kept beside it for matching the config. */
export const Who = ({ p }: { p: P | null }) => {
  if (!p) return <>—</>;
  if (p.id.startsWith(DASHBOARD)) return <>{whoText(p)}</>;
  return p.name ? <>{p.name} <span className="nj-muted nj-small" translate="no">{p.id}</span></> : <code translate="no">{p.id}</code>;
};
