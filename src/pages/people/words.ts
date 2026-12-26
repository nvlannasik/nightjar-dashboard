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

/** The agent asks Slack only about an id of this shape; for any other an error code says nothing. */
const SLACK_ID = /^[UW][A-Z0-9]{2,}$/;

/** Slack has no such user: no name, though the agent says it asked for every name and none failed. With an error code a missing name says nothing. */
export const unknownToSlack = (m: M, namesError: string | null): boolean => m.name === null && !isDashboard(m.id) && (namesError === null || !SLACK_ID.test(m.id));

/** A Slack account that can press a button: not a dashboard account, not left, and not an id Slack does not know. */
export const inSlack = (m: M, namesError: string | null): boolean => !isDashboard(m.id) && !m.deactivated && !unknownToSlack(m, namesError);

/** Who can approve in Slack: on the approvers' list (or the on-call list that stands in) and in Slack. */
export const slackApprovers = (p: P): M[] => p.members.filter((m) => m.approver && inSlack(m, p.names_error));

/** The page's one sentence: who can approve a fix. An open rule leads, as the API says it is open; a count is never read as "restricted". */
export function titleOf(p: P): string {
  const { approve, dashboard_admins: admins } = p.policy;
  if (approve.open) return "Anyone in Slack can approve a fix";
  const n = slackApprovers(p).length;
  const adm = `${count(admins).toLowerCase()} ${admins === 1 ? "admin" : "admins"} of this dashboard`;
  if (n === 0) return admins > 0 ? `Nobody in Slack can approve a fix, only the ${admins === 1 ? "admin of this dashboard" : adm}` : "Nobody can approve a fix";
  const slack = `${Cap(count(n))} ${n === 1 ? "person" : "people"} in Slack`;
  return admins > 0 ? `${slack} and the ${adm} can approve a fix` : `${slack} can approve a fix, and nobody on the dashboard`;
}

export type Row = { what: string; who: string; open: boolean; setting: string | null; whileEmpty: string | null };

const row = (what: string, r: R, who: string, nobody = "Anyone in Slack"): Row => ({ what, who: r.open ? nobody : who, open: r.open, setting: r.setting, whileEmpty: null });

/** How many of a rule's list can really do it, and for the rest why not: "1 person, of 3 on the list: one has left Slack". */
function reach(p: P, r: R, onList: (m: M) => boolean, from = "", list = "the list"): string {
  const ms = p.members.filter((m) => !isDashboard(m.id) && onList(m));
  const left = ms.filter((m) => m.deactivated).length;
  const unknown = ms.filter((m) => !m.deactivated && unknownToSlack(m, p.names_error)).length;
  const n = ms.length - left - unknown;
  const why = andList([left > 0 && `${count(left).toLowerCase()} ${left === 1 ? "has" : "have"} left Slack`, unknown > 0 && `${count(unknown).toLowerCase()} ${unknown === 1 ? "is" : "are"} not known to Slack`].filter((s): s is string => !!s));
  return `${n === 0 ? "Nobody" : people_(n)}${from}${r.count > n ? `, of ${fmtInt(r.count)} on ${list}${why ? `: ${why}` : ""}` : ""}`;
}

/** What a person in Slack may do, then what an admin may do on the dashboard. */
export function policyRows(p: P): Row[] {
  const { approve, mention, paged, dashboard_admins: admins } = p.policy;
  const approvers = row("Approve or reject a fix in Slack", approve, reach(p, approve, (m) => m.approver, approve.via_on_call ? ", from the on-call list" : "", approve.via_on_call ? "it" : "the list"));
  // The on-call list stands in: the people are in its setting, and the approvers' setting is the one that is empty.
  if (approve.via_on_call && !approve.open) { approvers.setting = paged.setting; approvers.whileEmpty = approve.setting; }
  return [
    approvers,
    row("Ask the agent something or confirm a cause", mention, reach(p, mention, (m) => m.allowed || m.on_call || m.approver, ", on-call and approvers included")),
    row("Get paged when the agent is unsure", paged, reach(p, paged, (m) => m.on_call), "Nobody"),
    { what: "Approve or reject on the dashboard", who: admins > 0 ? people_(admins) : "Nobody", open: false, setting: null, whileEmpty: null },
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
    else if (!m.deactivated && m.listed && lists.length > 0 && unknownToSlack(m, p.names_error)) out.push(`${called(m)} is on ${andList(lists)}, and Slack knows nobody by that id.`);
  }
  if (!approve.open) {
    for (const m of p.members) {
      const n = m.approved + m.rejected;
      if (!isDashboard(m.id) && !m.listed && n > 0) out.push(`${called(m)} decided ${n} ${n === 1 ? "fix" : "fixes"} in the last 30 days and is on no list.`);
    }
  }
  return out;
}
