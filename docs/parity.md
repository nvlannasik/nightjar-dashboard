# The dashboard against the old one

This lists every address the old, server-rendered dashboard answered, what answers it now, and what is different on
purpose. "The old dashboard" is the TypeScript one inside the agent; "now" is this app and the agent's `/api/v1`.
"Differs on purpose" always names where the choice is written down: a decision of one of the build plans
(4a to 4d and the look's plan, named by their letter and number), a section of the look's design, or a ruling.
Where nothing is named, nothing differs beyond the new look.

Who may open what is one table, in `src/app/roles.test.tsx`, checked against the router: every address, every role,
and signed out. A reader gets the monitor and infrastructure pages, a developer also the agent's pages, an admin also
People and Users.

## Every address of the old dashboard

| Old address | Old module | Now | Differs on purpose |
|---|---|---|---|
| `/` | overview-views | `/` Overview | The sentence, the picture of the window's incidents on the branch, the amber block for the oldest proposal that waits (look design, section 4). Days and hours in the picture are the reader's own, read in the browser (4b D6). |
| `/incidents` | views | `/incidents` | One filter field with chips, a list grouped by day, a preview beside it from 1200 px (look design, section 4). Dates are the reader's local midnight; the old address names still work (4b D1). `severity=unknown` matches an alert with no severity (4b D3). |
| `/incidents/:id` | incident-views | `/incidents/:id` | An admin approves or rejects a waiting fix on this page; the old page only linked to Slack (look design, section 4, "Deciding about a fix"). A fix's backup never leaves the agent, only that there is one (4b D4). The harness section is for developers, with results cut to a size and a first line (4b D5, 4d F1). |
| `/incidents/:id/postmortem` | views | `/incidents/:id/postmortem` | Facts and contents side by side (look design, section 4). |
| `/incidents/:id/postmortem.md` | views | `/incidents/:id/postmortem.md` | The download is made in the browser from the draft the page holds; the address leads to the draft's page when opened (4b D9). |
| `/postmortems` | views | `/postmortems` | |
| `/digests` | digest-views | `/digests` | The days beside the day (look design, section 4). |
| `/nodes` | node-views | `/nodes` Hosts | The three host pages read one model, kept for 15 seconds (4c E1). A host with nothing to read says "no report" in the lists, and on its own page whether it never reported, has an agent that sends no snapshot, or sent one that could not be read; a silent 6-hour period is "no report" in the chart and its table, never zero, and the chart says in how many periods (4c E5). |
| `/nodes/c/:name` | node-views | `/nodes/c/:cluster` | As above (4c E1, E5). |
| `/nodes/h/:id` | node-views | `/nodes/h/:host` | As above (4c E1, E5). |
| `/topology` | topology | `/topology` | The map is a chunk of its own, loaded when the page opens (4c E7). |
| `/cluster` | cluster-views | `/cluster` | The map is a chunk of its own (4c E7); the chosen cluster and namespace stay in the address (4c E8). |
| `/memory` | memory-views | `/memory` Alert memory | Developer and admin only. |
| `/memory/alert` | memory-views | `/memory/alert` | The recall shown is the agent's own recall, asked of the agent (4d F6). |
| `/memory/threads` | memory-views | `/memory/threads` Conversations | Developer and admin only. |
| `/memory/threads/:ts` | memory-views | `/memory/threads/:ts` | A tool result is a size and a first line of at most 160 characters, a tool call's input at most 300 (4d F1). A conversation that is no longer held still gets its page, with its incident (4d F2). |
| `/harness` | harness-views | `/harness` | Developer and admin only. |
| `/harness/:gate` | harness-views | `/harness/:gate` Check | Only the checks the agent names are addresses; any other name is "not found". |
| `/bench` | bench-views | `/bench` Benchmark | The history is built into the agent's image, and the sums by case and by configuration are made by the agent (4d F5). |
| `/context` | context | `/context` | Developer and admin only. |
| `/context/:skill` | context | `/context/:skill` | |
| `/prompt` | agent-views | `/prompt` | Reached from Context; it has no entry of its own in the sidebar. |
| `/people` | people-views | `/people` People | See the next section. |
| `/api/trace/:ts` | server | no page | Now `GET /api/v1/traces/{ts}`, for developers only, whole, and refused above 16 MB (4d F3). The conversation's page has it as "Download the steps": the page fetches it and saves it, and says in words when the agent refuses (above 16 MB, or above 2,000 events). |
| `/api/replay-candidates` | server | no page | Now `GET /api/v1/replay/candidates`, for developers. The conversation's page has it as "Download the steps": the page fetches it and saves it, and says in words when the agent refuses (above 16 MB, or above 2,000 events). |
| `/login`, `/logout` | auth | `/sign-in`, and the sign-out buttons | Sign-in with local accounts and a session cookie (phase 4 design, section 9; 4a). The old address is gone and answers the app's "not found" page. |
| `/theme/auto`, `/theme/light`, `/theme/dark` | theme | the finder and the account page | The choice is kept in the browser and applied at once, with no request. The old addresses are gone. |
| `/assets/*` | assets | `/assets/*` | Served by the web server from the image, hashed. The old ones are gone. |
| `/healthz` | server | none in the dashboard | The web server has no such address; a request gets the app's "not found" page. |

Two pages are new and have no old address: `/users` (accounts of this dashboard, admin only, 4a) and `/account`
(your own name, password and theme). `/more` is the phone's list of what has no tab.

## People

The old page was a shelf of four counts, a policy table and a member table. Now:

- **The sentence** is who can approve a fix in Slack and, since the look's plan, the admins of this dashboard, who can
  approve on the page (look design, section 5, item 5). An open rule leads instead: "Anyone in Slack can approve a
  fix", in the colour of a failure. A rule is open only when the agent says it is, never because a count is small (4d F4).
- **Who may do what** has a fourth row for the dashboard, "set by the role Admin". An open row says that its setting
  is empty. When the approvers' list is empty and the on-call list stands in, the row says so.
- **Everyone the agent knows** replaces the badges of the old table with marks. A person Slack gave no name for shows
  the id; one who left Slack says so; a decider who is on no list says so. A decision made on the dashboard shows the
  username, "on the dashboard". Counts are of the last 30 days. "Last approval" says "none" for somebody who only
  rejected, and "time not recorded" for an approval the agent has no time for. It never says "never".
- **Why names are missing** is said in words when Slack gave a reason, and is not said when it did not.
- **Things to tidy** holds only what the data shows: somebody who left Slack and is still on a list, and somebody who
  decided and is on no list. It is left out when there is nothing, and the second is not reported when the approval
  rule is open, because then there is no list to be on.
- The sidebar has People before Users, for admins only (4d F7).

## What is not shown from the old pages

- The old People page showed the id beside every name so that a person could be matched to the agent's settings. The
  id is now shown only where there is no name.
- The old page said "Anyone in the channel"; the rule is about Slack as a whole, and the page says "Anyone in Slack".
- A tool's full result in a conversation is never on a page (4d F1); "Download the steps" on the conversation's page has it, for developers.

## Not covered

- This list was made from the old dashboard's address table and the plans' decisions. It was not made by running the
  old and the new dashboard side by side on the same data.
- Touch is tried in a desktop browser with a touch context, not on a phone.
