import type { components } from "../../api/schema";
import { fmtInt } from "../../lib/format";
import { andList, count } from "../../lib/words";
import { whoText } from "../../ui/who";

type P = components["schemas"]["People"];
type M = components["schemas"]["Member"];
type R = components["schemas"]["Rule"];

/** A decision taken on the dashboard is stored as `dashboard:<username>`: no Slack id, no list. */
export const isDashboard = (id: string): boolean => id.startsWith("dashboard:");

const people_ = (n: number): string => `${fmtInt(n)} ${n === 1 ? "person" : "people"}`;
const Cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The page's one sentence: who can approve a fix. An open rule leads, as the API says it is open; a count is never read as "restricted". */
export function titleOf(p: P): string {
  const { approve, dashboard_admins: admins } = p.policy;
  if (approve.open) return "Anyone in Slack can approve a fix";
  const slack = `${Cap(count(approve.count))} ${approve.count === 1 ? "person" : "people"} can approve a fix in Slack`;
  return admins > 0 ? `${slack} and the ${count(admins).toLowerCase()} ${admins === 1 ? "admin" : "admins"} of this dashboard` : `${slack}, and nobody on the dashboard`;
}

export type Row = { what: string; who: string; open: boolean; setting: string | null };

const row = (what: string, r: R, who: (r: R) => string, nobody = "Anyone in Slack"): Row => ({ what, who: r.open ? nobody : who(r), open: r.open, setting: r.setting });

/** What a person in Slack may do, then what an admin may do on the dashboard. */
export function policyRows(p: P): Row[] {
  const { approve, mention, paged, dashboard_admins: admins } = p.policy;
  return [
    row("Approve or reject a fix in Slack", approve, (r) => `${people_(r.count)}${r.via_on_call ? ", from the on-call list" : ""}`),
    row("Ask the agent something", mention, (r) => `${people_(r.count)}, on-call and approvers included`),
    row("Get paged when the agent is unsure", paged, (r) => people_(r.count), "Nobody"),
    { what: "Approve or reject on the dashboard", who: admins > 0 ? people_(admins) : "Nobody", open: false, setting: null },
  ];
}

const AUTH = new Set(["invalid_auth", "not_authed", "token_revoked", "token_expired", "account_inactive"]);

/** Why some names are missing, in words; null when Slack answered for every one it was asked about. */
export function namesNote(code: string | null): string | null {
  if (!code) return null;
  const why = code === "missing_scope" ? "the agent's Slack app is not allowed to read names"
    : code === "unavailable" ? "Slack did not answer"
    : code === "timeout" ? "Slack took too long"
    : code === "ratelimited" ? "Slack asked the agent to wait"
    : AUTH.has(code) ? "Slack refused the agent's access"
    : `Slack answered with "${code}"`;
  return `Some names could not be read: ${why}. Those people show as their ids.`;
}

/** Who a sentence calls somebody: the name, else the id; a dashboard account as the username. */
export const called = (m: M): string => (isDashboard(m.id) ? whoText({ id: m.id, name: m.name }) : m.name ?? m.id);

/** Only what the data proves: somebody who left Slack and is still on a list, and somebody who decided and is on none (not when the rule is open, where there is no list to be on). */
export function tidy(p: P): string[] {
  const { approve } = p.policy;
  const out: string[] = [];
  for (const m of p.members) {
    if (isDashboard(m.id)) continue;
    const lists = [m.on_call && "the on-call list", m.approver && !approve.via_on_call && "the approvers' list", m.allowed && "the list of people who may ask"].filter((s): s is string => !!s);
    if (m.deactivated && m.listed && lists.length > 0) out.push(`${called(m)} has left Slack and is still on ${andList(lists)}.`);
  }
  if (!approve.open) {
    for (const m of p.members) {
      const n = m.approved + m.rejected;
      if (!isDashboard(m.id) && !m.listed && n > 0) out.push(`${called(m)} decided ${n} ${n === 1 ? "fix" : "fixes"} in the last 30 days and is on no list.`);
    }
  }
  return out;
}
