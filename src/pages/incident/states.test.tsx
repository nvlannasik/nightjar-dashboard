import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { components } from "../../api/schema";
import { waiting } from "../../test/incidents";
import { ago, check, fixedClock, MIN, open, section } from "../../test/incident";

fixedClock();
type D = components["schemas"]["IncidentDetail"];
type R = components["schemas"]["Remediation"];
type Stage = components["schemas"]["Progress"]["stage"];

const SWEPT = "outcome unknown — the agent restarted while this ran; check the target before retrying";
const alice = { id: "U1", name: "Alice" };
const rem = (o: Partial<R>): R => ({ ...waiting.remediations[0]!, status: "succeeded", executed_at: ago(9 * MIN), created_at: ago(10 * MIN), approved_by: alice, ...o });
const of = (stage: Stage, r: R, o: Partial<D> = {}): D => ({ ...waiting, progress: { stage, until: null }, remediations: [r], ...o });
const vm = { action: "vm_restart_service", params: { unit: "postgresql.service", host: "db-1" } };
const text = (el: Element | null) => el?.textContent ?? null;

// One incident per state, and the words each part prints for it: the way, the block, what happened and the fix in full.
// `never`: words no part may print for that state (the contradictions this table exists to keep out).
type Row = { state: string; d: D; way: string[]; block: string[] | null; events: string[]; never: string[] };
const rows: Row[] = [
  {
    state: "window ended by the clock, no read since",
    d: { ...waiting, progress: { stage: "needs_you", until: ago(MIN) } },
    way: ["The approval window has passed", "Reading the incident again."], block: ["The approval window has passed", "Reading the incident again."],
    events: ["The approval window has passed", "Reading the incident again."], never: ["Nobody approved", "nobody approved", "Nothing ran", "expired", "Approve"],
  },
  {
    state: "a read after the window still says proposed",
    d: of("no_fix", rem({ status: "proposed", approved_by: null, executed_at: null, created_at: ago(20 * MIN) })),
    way: ["The fix expired", "nobody approved it in time"], block: null, events: ["Nobody approved the fix in time"], never: ["Reading the incident again"],
  },
  {
    state: "the agent closed it unanswered",
    d: of("no_fix", rem({ status: "rejected", approved_by: null, executed_at: null, created_at: ago(20 * MIN) })),
    way: ["The fix expired", "nobody approved it in time"], block: null, events: ["Nobody approved the fix in time"], never: ["Reading the incident again"],
  },
  {
    state: "the incident was resolved inside the window",
    d: of("cleared", rem({ status: "proposed", approved_by: null, executed_at: null }), { resolved_at: ago(5 * MIN) }),
    way: ["The fix was not needed any more", "the incident was resolved first"], block: null, events: ["The fix was not needed any more", "The incident was resolved"], never: ["alert cleared", "Alert cleared"],
  },
  {
    state: "cut off by a restart of the agent",
    d: of("not_held", rem({ status: "failed", result: SWEPT })),
    way: ["Outcome unknown", "The agent restarted while this ran; check the target before retrying."], block: ["Outcome unknown", "The agent restarted while this ran; check the target before retrying."],
    events: ["Outcome unknown", "The agent restarted while this ran; check the target before retrying."], never: ["The fix failed", "It failed", "Fix failed"],
  },
  {
    state: "no answer in time",
    d: of("not_held", rem({ status: "failed", result: "outcome unknown — no answer within 45 seconds. The change may have been applied: check it in the cluster before trying again." })),
    way: ["Outcome unknown", "No answer within 45 seconds. The change may have been applied: check it in the cluster before trying again."], block: ["Outcome unknown", "No answer within 45 seconds. The change may have been applied: check it in the cluster before trying again."],
    events: ["Outcome unknown", "No answer within 45 seconds. The change may have been applied: check it in the cluster before trying again."], never: ["The fix failed", "restarted", "Fix failed"],
  },
  {
    state: "failed",
    d: of("not_held", rem({ status: "failed", result: "forbidden: cannot patch deployments" })),
    way: ["The fix failed"], block: ["The fix failed"], events: ["It failed."], never: ["Outcome unknown"],
  },
  {
    state: "did not hold",
    d: of("not_held", rem({ check: check({ status: "done", verdict: "unchanged", detail: "still firing", checked_at: ago(MIN) }) })),
    way: ["The fix did not hold"], block: ["The fix did not hold"], events: ["The fix did not hold"], never: ["made it worse", "Outcome unknown"],
  },
  {
    state: "made it worse",
    d: of("not_held", rem({ check: check({ status: "done", verdict: "worse", detail: "more pods fail", checked_at: ago(MIN) }) })),
    way: ["The fix made it worse"], block: ["The fix made it worse"], events: ["The fix made it worse"], never: ["did not hold"],
  },
  {
    state: "a host restart, queued a moment ago",
    d: of("no_fix", rem({ ...vm, executed_at: ago(10_000) })),
    way: ["The restart was queued", "the host reports in the Slack thread"], block: ["The restart was queued", "The host reports in the Slack thread."],
    events: ["The restart was queued", "The host reports in the Slack thread."], never: ["applied", "was applied", "Waiting for the check"],
  },
  {
    state: "a host restart, an hour ago",
    d: of("no_fix", rem({ ...vm, executed_at: ago(60 * MIN) })),
    way: ["The restart was queued", "the host reports in the Slack thread"], block: null, events: ["The restart was queued"], never: ["applied", "no verdict"],
  },
  {
    state: "a fix ran a moment ago and its check is not stored yet",
    d: of("no_fix", rem({ executed_at: ago(10_000) })),
    way: ["The fix was applied", "waiting for the check"], block: ["The fix ran", "Waiting for the check"], events: ["Alice approved the fix"], never: ["no verdict", "not checked"],
  },
  {
    state: "a pull request opened a moment ago",
    d: of("no_fix", rem({ params: { ...waiting.remediations[0]!.params, gitops: true }, result: "https://git.example/pr/1", executed_at: ago(10_000) })),
    way: ["Pull request opened"], block: ["Pull request opened", "Open the pull request"], events: ["Alice approved the fix"], never: ["Waiting for the check", "not checked", "The fix ran", "no verdict"],
  },
  {
    state: "a cordon ran a moment ago (it never gets a check)",
    d: of("no_fix", rem({ action: "k8s_cordon", params: { node: "worker1" }, result: "ok", executed_at: ago(10_000) })),
    way: ["The fix was applied"], block: ["The fix ran"], events: ["Alice approved the fix"], never: ["Waiting for the check", "waiting for the check", "not checked", "no verdict"],
  },
  {
    state: "two fixes, the first did not hold and the second is applying",
    d: {
      ...of("applying", rem({})),
      remediations: [
        rem({ id: 1, created_at: ago(30 * MIN), executed_at: ago(25 * MIN), check: check({ status: "done", verdict: "unchanged", detail: "still firing", checked_at: ago(20 * MIN) }) }),
        rem({ id: 2, status: "executing", created_at: ago(5 * MIN), executed_at: null }),
      ],
    },
    way: ["Fix 1 did not hold", "Applying fix 2"], block: ["Applying the fix"], events: ["Fix 1 did not hold", "Alice approved fix 2"], never: ["not checked", "Waiting for the check"],
  },
  {
    state: "a check that ended without a verdict",
    d: of("no_fix", rem({ check: check({ status: "done", verdict: null, detail: "the pods are gone", checked_at: ago(MIN) }) })),
    way: ["The fix was applied", "no verdict"], block: null, events: ["Alice approved the fix"], never: ["not checked", "Waiting for the check", "The fix held", "recovered"],
  },
  {
    state: "a fix ran long ago and was never checked",
    d: of("no_fix", rem({ executed_at: ago(2 * 60 * MIN) })),
    way: ["The fix was applied", "not checked"], block: null, events: ["Alice approved the fix"], never: ["no verdict", "Waiting for the check"],
  },
  {
    state: "a pull request that was never merged",
    d: of("no_fix", rem({ params: { ...waiting.remediations[0]!.params, gitops: true }, check: check({ status: "expired", detail: "closed unmerged" }) })),
    way: ["The change was never applied", "closed unmerged"], block: null, events: ["The change was never applied"], never: ["was not merged"],
  },
  {
    state: "resolved by a person's word",
    d: of("cleared", rem({ status: "rejected", executed_at: null }), { resolved_at: ago(MIN) }),
    way: ["Resolved"], block: null, events: ["The incident was resolved"], never: ["alert cleared", "The alert cleared"],
  },
];

describe("the table of states: the way, the block, what happened and the fix in full say the same thing", () => {
  it.each(rows)("$state", async ({ d, way, block, events, never }) => {
    await open(d);
    const w = text(document.querySelector(".nj-way"))!;
    const b = text(document.querySelector(".nj-block"));
    const e = text(section("What happened"))!;
    const f = text(section("Fixes"))!;
    for (const s of way) { expect(w).toContain(s); if (s !== "Resolved") expect(f).toContain(s.replace(/^The fix /, "")); }
    if (block === null) expect(b).toBeNull(); else for (const s of block) expect(b).toContain(s);
    for (const s of events) expect(e).toContain(s);
    for (const s of never) for (const part of [w, b ?? "", e, f]) expect(part).not.toContain(s);
    expect(within(section("Fixes")).getAllByText(d.remediations[0]!.action).length).toBeGreaterThan(0);
  });
  it("an approval window that has passed has no live button, in the block or the page", async () => {
    await open(rows[0]!.d);
    expect(screen.queryByRole("button", { name: /Approve|Reject/ })).toBeNull();
  });
});
