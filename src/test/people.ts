// Invented answers of /people, in the API's shape, for the People page's tests and for scripts/serve-dist.mjs (erasable syntax only,
// no imports but types). "now" is fixtures.NOW (2026-12-22T09:00Z). Nothing here is a real person, address or workspace.
import type { components } from "../api/schema";

type S = components["schemas"];

const rule = (o: Partial<S["Rule"]> & Pick<S["Rule"], "setting">): S["Rule"] => ({ open: false, count: 0, via_on_call: false, ...o });
const policy = (o: Partial<S["PeoplePolicy"]> = {}): S["PeoplePolicy"] => ({
  dashboard_admins: 2,
  approve: rule({ setting: "SLACK_APPROVER_USERS", count: 1 }),
  mention: rule({ setting: "SLACK_ALLOWED_USERS", count: 4 }),
  paged: rule({ setting: "SLACK_ONCALL_USERS", count: 2 }),
  ...o,
});
const member = (id: string, o: Partial<S["Member"]> = {}): S["Member"] => ({
  id, name: null, handle: null, title: null, deactivated: false, on_call: false, approver: false, allowed: false, listed: true,
  approved: 0, rejected: 0, last_approval: null, ...o,
});

/** The drawn page: one approver, a rejection with no approval, somebody who left and is still on a list, somebody Slack has no name for, and a decider on no list. */
export const people: S["People"] = {
  policy: policy(),
  names_error: null,
  members: [
    member("U0EXAMPLE2", { name: "Ben Sample", handle: "ben", on_call: true, rejected: 1 }),
    member("U0EXAMPLE1", { name: "Rina Example", handle: "rina", title: "Site reliability", on_call: true, approver: true, approved: 11, rejected: 2, last_approval: "2026-12-22T06:00:00Z" }),
    member("U0EXAMPLE3", { name: "Tari Placeholder", deactivated: true, allowed: true }),
    member("U0EXAMPLE4", { allowed: true }),
    member("U0EXAMPLE5", { listed: false, approved: 1, last_approval: "2026-12-04T09:00:00Z" }),
  ],
};

/** Every rule open and Slack refused the names: one person who decided, known by the id alone. */
export const peopleOpen: S["People"] = {
  policy: policy({
    dashboard_admins: 1,
    approve: rule({ setting: "SLACK_APPROVER_USERS", open: true }), mention: rule({ setting: "SLACK_ALLOWED_USERS", open: true }), paged: rule({ setting: "SLACK_ONCALL_USERS", open: true }),
  }),
  names_error: "missing_scope",
  members: [member("U0EXAMPLE1", { listed: false, approved: 3, last_approval: "2026-12-21T09:00:00Z" })],
};

/** Nobody is on a list and nobody decided. */
export const peopleNone: S["People"] = { ...peopleOpen, names_error: null, members: [] };

/** What the agent sends when Slack did not answer: no name for anybody, the approvers' list empty so the on-call list stands in, the people who may ask not limited, and a decider on the dashboard. */
export const peopleReal: S["People"] = {
  policy: policy({
    dashboard_admins: 1,
    approve: rule({ setting: "SLACK_APPROVER_USERS", count: 2, via_on_call: true }), mention: rule({ setting: "SLACK_ALLOWED_USERS", open: true }), paged: rule({ setting: "SLACK_ONCALL_USERS", count: 2 }),
  }),
  names_error: "unavailable",
  members: [
    member("dashboard:alice", { name: "alice", approver: true, listed: false, approved: 2, last_approval: "2026-12-22T08:00:00Z" }),
    member("U0EXAMPLE1", { on_call: true, approver: true, approved: 4, rejected: 1, last_approval: "2026-12-20T09:00:00Z" }),
    member("U0EXAMPLE2", { on_call: true, approver: true }),
  ],
};

const long = "An-extremely-long-name-that-someone-typed-into-a-profile-and-nobody-shortened-".repeat(2).slice(0, 120);

/** Forty people, one name of 120 characters, one who left and is still paged, a policy with approvers set and the people who may ask not limited. */
export const peopleMany: S["People"] = {
  policy: policy({ dashboard_admins: 3, approve: rule({ setting: "SLACK_APPROVER_USERS", count: 3 }), mention: rule({ setting: "SLACK_ALLOWED_USERS", open: true }), paged: rule({ setting: "SLACK_ONCALL_USERS", count: 5 }) }),
  names_error: "timeout",
  members: [
    member("U0EXAMPLE01", { name: long, handle: "long", title: "A title that is also a good deal longer than any column was drawn for", on_call: true, approver: true, approved: 5, last_approval: "2026-12-22T08:30:00Z" }),
    member("U0EXAMPLE02", { name: "Mina Example", deactivated: true, on_call: true, rejected: 2 }),
    member("dashboard:alice", { name: "alice", approver: true, listed: false, approved: 1, last_approval: "2026-12-21T08:00:00Z" }),
    ...Array.from({ length: 36 }, (_, i) => member(`U0EXAMPLE${String(i + 3).padStart(2, "0")}`, i % 4 === 0 ? { name: `Person ${i + 3}`, allowed: true } : { allowed: true, ...(i % 7 === 0 ? { approved: 1, rejected: 1, last_approval: "2026-12-10T08:00:00Z" } : {}) })),
    member("U0EXAMPLE99", { listed: false, rejected: 1 }),
  ],
};

/** Three names on the approvers' list: one in Slack, one who left, one that Slack knows nobody by. Slack answered for every name. */
export const peopleLeft: S["People"] = {
  policy: policy({ approve: rule({ setting: "SLACK_APPROVER_USERS", count: 3 }), mention: rule({ setting: "SLACK_ALLOWED_USERS", count: 3 }), paged: rule({ setting: "SLACK_ONCALL_USERS", count: 1 }) }),
  names_error: null,
  members: [
    member("U0EXAMPLE1", { name: "Rina Example", handle: "rina", on_call: true, approver: true, approved: 4, last_approval: "2026-12-22T06:00:00Z" }),
    member("U0EXAMPLE6", { name: "Jun Sample", deactivated: true, approver: true, approved: 2, last_approval: "2026-12-10T06:00:00Z" }),
    member("U0EXAMPLE9", { approver: true }),
  ],
};
