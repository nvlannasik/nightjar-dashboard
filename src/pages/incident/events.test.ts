import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { components } from "../../api/schema";
import { incident, NOW } from "../../test/fixtures";
import { TIME } from "../../test/unfinished";
import { eventsOf } from "./events";

type D = components["schemas"]["IncidentDetail"];
type R = D["remediations"][number];
const now = new Date(NOW);
const MIN = 60_000;
const at = (ms: number) => new Date(now.getTime() - ms).toISOString();
const TZ = process.env.TZ;
beforeAll(() => { process.env.TZ = "UTC"; });
afterAll(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });

const bare: D = { ...incident, created_at: at(40 * MIN), fired_at: at(65 * MIN), resolved_at: null, confidence: "high", progress: { stage: "cleared", until: null },
  changes: null, remediations: [], feedback: [], children: [], usage: [], parent_id: null };
const rem = (o: Partial<R> = {}): R => ({ id: 1, action: "k8s_rollout_restart", params: { kind: "deployment", name: "orders-api" }, has_backup: false, status: "succeeded",
  approved_by: { id: "U1", name: "Alice" }, result: null, created_at: at(30 * MIN), executed_at: at(29 * MIN), check: null, ...o });
const lines = (d: D) => eventsOf(d, now).map((e) => `${e.time}|${e.kind}|${e.title}${e.text ? `|${e.text}` : ""}`);

describe("eventsOf", () => {
  it("the alert and the analysis, in time order, with the calls it took", () => {
    expect(lines({ ...bare, usage: incident.usage })).toEqual([
      "07:55|alert|The alert fired|KubernetesContainerOomKiller, shop",
      "08:20|agent|The agent posted the cause|High confidence, after 11 model calls.",
    ]);
  });
  it("no analysis, no cause; a row never recorded as fired says it was recorded; no calls adds nothing; no confidence says so", () => {
    expect(lines({ ...bare, rca: "", fired_at: null })).toEqual(["08:20|alert|The alert was recorded|KubernetesContainerOomKiller, shop"]);
    expect(lines({ ...bare, confidence: null })[1]).toBe("08:20|agent|The agent posted the cause|Confidence not rated.");
  });
  it.each([[null], ["unknown"]])("a confidence of %s is not rated", (c) => {
    expect(lines({ ...bare, confidence: c })[1]).toBe("08:20|agent|The agent posted the cause|Confidence not rated.");
  });
  it("an investigation that did not finish says so, with what it used", () => {
    const usage = [{ ...incident.usage[0]!, calls: 4 }];
    expect(lines({ ...bare, rca: TIME, usage })[1]).toBe("08:20|agent|The investigation did not finish|After 4 model calls.");
    expect(lines({ ...bare, rca: TIME, usage: [] })[1]).toBe("08:20|agent|The investigation did not finish");
  });
  it("an analysis with no cause section is posted", () => {
    expect(lines({ ...bare, rca: "The pods restart.", usage: [] })[1]).toBe("08:20|agent|The agent posted its analysis|High confidence.");
  });
  it("changes and commits come first, as people, with the fields, the author and the short sha as a link", () => {
    const e = eventsOf({ ...bare, changes: incident.changes }, now);
    expect(e.slice(0, 3).map((x) => `${x.time}|${x.kind}|${x.title}${x.text ? `|${x.text}` : ""}`)).toEqual([
      "00:00|person|deployment/storefront was restarted",
      "07:45|person|orders-api 1.9.0: keep recent orders in memory|by alice",
      "07:50|person|deployment/orders-api rolled out revision 14|orders-api.image registry.example/orders-api:1.8.0 → registry.example/orders-api:1.9.0",
    ]);
    const commit = e.find((x) => x.commit)!;
    expect(commit.commit).toEqual({ sha: "4f1c2d3", url: "https://git.example/shop/deploy/commit/4f1c2d3" });
    expect(e.map((x) => x.at)).toEqual([...e.map((x) => x.at)].sort());
  });
  it("a commit address that is not http(s) is no link", () => {
    const c = incident.changes!;
    const e = eventsOf({ ...bare, changes: { ...c, commits: [{ ...c.commits[0]!, url: "javascript:alert(1)" }] } }, now);
    expect(e.find((x) => x.commit)!.commit!.url).toBeNull();
  });
  it("each merged alert is an alert of its own", () => {
    // a child with no recorded start stands at the time it was recorded
    expect(lines({ ...bare, children: incident.children }).filter((l) => l.includes("|alert|"))).toEqual([
      "07:55|alert|The alert fired|KubernetesContainerOomKiller, shop", "08:24|alert|PodNotReady was recorded as well", "08:27|alert|HighErrorRate fired as well|checkout-gateway",
    ]);
  });

  describe("fixes", () => {
    const waiting = (until: string): D => ({ ...bare, progress: { stage: "needs_you", until }, remediations: [rem({ status: "proposed", executed_at: null, approved_by: null, created_at: at(4 * MIN) })] });
    it("a proposal that waits is `needs`, with what it does", () => {
      expect(lines(waiting(at(-20 * MIN))).at(-1)).toBe("08:56|needs|The agent proposed a fix|Restart orders-api. Waiting for approval.");
    });
    it("a proposal past its window by the clock is the agent's, does not say it waits, and says only that the page reads again", () => {
      expect(lines(waiting(at(MIN))).slice(-2)).toEqual(["08:56|agent|The agent proposed a fix|Restart orders-api.", "|agent|The approval window has passed|Reading the incident again."]);
    });
    it("one a read has seen past its window (no longer needs_you) is the proof: nobody approved it in time", () => {
      const d = { ...waiting(at(MIN)), progress: { stage: "no_fix" as const, until: null } };
      expect(lines(d).slice(-2)).toEqual(["08:56|agent|The agent proposed a fix|Restart orders-api.", "|agent|Nobody approved the fix in time"]);
    });
    it("proposed, decided by a person, checked: the verdict held is `held`, with the detail", () => {
      const d = { ...bare, remediations: [rem({ check: { status: "done", verdict: "recovered", detail: "the alert cleared", checked_at: at(20 * MIN), due_at: null } })] };
      expect(lines(d).slice(2)).toEqual([
        "08:30|agent|The agent proposed a fix|Restart orders-api.", "08:31|person|Alice approved the fix", "08:40|held|The fix held|the alert cleared",
      ]);
    });
    it("did not hold and worse are the agent's; several fixes are numbered; a person on the dashboard is named so", () => {
      const d = { ...bare, remediations: [
        rem({ id: 1, check: { status: "done", verdict: "unchanged", detail: "1 of 2 pods ready", checked_at: at(20 * MIN), due_at: null } }),
        rem({ id: 2, created_at: at(10 * MIN), executed_at: at(9 * MIN), approved_by: { id: "dashboard:alice", name: null }, check: { status: "done", verdict: "worse", detail: null, checked_at: at(5 * MIN), due_at: null } }),
      ] };
      expect(lines(d).slice(2)).toEqual([
        "08:30|agent|The agent proposed fix 1|Restart orders-api.", "08:31|person|Alice approved fix 1", "08:40|agent|Fix 1 did not hold|1 of 2 pods ready",
        "08:50|agent|The agent proposed fix 2|Restart orders-api.", "08:51|person|alice approved fix 2 on the dashboard", "08:55|agent|Fix 2 made it worse",
      ]);
    });
    it("a rejection on the dashboard is said the same way round", () => {
      const d = { ...bare, remediations: [rem({ status: "rejected", executed_at: null, approved_by: { id: "dashboard:alice", name: null } })] };
      expect(lines(d)[3]).toBe("|person|alice rejected the fix on the dashboard");
    });
    it("a rejection has no time of its own: it stands after its proposal and shows none", () => {
      const d = { ...bare, remediations: [rem({ status: "rejected", executed_at: null })], feedback: [{ from: null, confirmed_root_cause: null, action_taken: null, outcome: null, created_at: at(5 * MIN) }] };
      expect(lines(d).slice(2)).toEqual(["08:30|agent|The agent proposed a fix|Restart orders-api.", "|person|Alice rejected the fix", "08:55|person|Somebody replied in Slack"]);
    });
    it("a proposal nobody answered is not a person's rejection: it lapsed", () => {
      const d = { ...bare, remediations: [rem({ status: "rejected", executed_at: null, approved_by: null })] };
      expect(lines(d).slice(2)).toEqual(["08:30|agent|The agent proposed a fix|Restart orders-api.", "|agent|Nobody approved the fix in time"]);
    });
    it("a pull request that was never merged is said", () => {
      const d = { ...bare, remediations: [rem({ check: { status: "expired", verdict: null, detail: "closed", checked_at: at(10 * MIN), due_at: null } })] };
      expect(lines(d).at(-1)).toBe("08:50|agent|The change was never applied|closed");
    });
    it("a failure and a check that ended without a verdict are said", () => {
      expect(lines({ ...bare, remediations: [rem({ status: "failed" })] })[3]).toBe("08:31|person|Alice approved the fix|It failed.");
      const d = { ...bare, remediations: [rem({ check: { status: "abandoned", verdict: null, detail: "the pod was replaced", checked_at: at(10 * MIN), due_at: null } })] };
      expect(lines(d).at(-1)).toBe("08:50|agent|The check ended without a verdict|the pod was replaced");
    });
  });

  it("a reply says who, the cause they confirmed, what they did and how it ended", () => {
    expect(lines({ ...bare, feedback: incident.feedback }).at(-1)).toBe(
      "08:55|person|Alice Example replied in Slack|Confirmed cause: The unbounded order cache of 1.9.0. Action: Rolled back to 1.8.0. Outcome: resolved.");
  });
  it("the end is `held` only when a fix is known to have held, else the agent's", () => {
    expect(lines({ ...bare, resolved_at: at(MIN) }).at(-1)).toBe("08:59|agent|The incident was resolved|After 1h 4m.");
    const held = { ...bare, resolved_at: at(MIN), remediations: [rem({ check: { status: "done", verdict: "recovered", detail: null, checked_at: at(20 * MIN), due_at: null } })] };
    expect(lines(held).at(-1)).toBe("08:59|held|The incident was resolved|After 1h 4m.");
    expect(lines({ ...held, remediations: [rem({ check: { status: "done", verdict: "unchanged", detail: null, checked_at: at(20 * MIN), due_at: null } })] }).at(-1)).toBe("08:59|agent|The incident was resolved|After 1h 4m.");
  });
  it("the day is written where it changes, also before the first entry when it is not the incident's own", () => {
    const e = eventsOf({ ...bare, changes: { changes: [{ at: at(30 * 3600_000), kind: "restart", workload: "deployment/shop", revision: null, diff: [] }], commits: [], unread: [] }, resolved_at: new Date(now.getTime() + 20 * 3600_000).toISOString() }, now);
    expect(e.map((x) => x.day)).toEqual(["Dec 21", "Dec 22", null, "Dec 23"]);
  });
  it("an entry whose time cannot be read stays where the data's order puts it", () => {
    const e = eventsOf({ ...bare, changes: { changes: [], commits: [{ sha: "abcdef0123", at: "not a date", author: "alice", message: "a commit", url: "https://git.example/c" }], unread: [] } }, now);
    expect(e.map((x) => `${x.time}|${x.title}`)).toEqual(["|a commit", "07:55|The alert fired", "08:20|The agent posted the cause"]);
    expect(e[0]!.at).toBeNull();
  });
  it("every kind of change shows its revision when it has one", () => {
    const c = (kind: string) => ({ at: at(80 * MIN), kind, workload: "deployment/shop", revision: "7", diff: [] });
    const t = (kind: string) => eventsOf({ ...bare, changes: { changes: [c(kind)], commits: [], unread: [] } }, now)[0]!.title;
    expect(["created", "deployed", "chart-upgrade", "values-changed", "restart", "spec-change"].map(t)).toEqual([
      "deployment/shop was created (revision 7)", "deployment/shop was deployed (revision 7)", "deployment/shop had its chart upgraded (revision 7)",
      "deployment/shop had its values changed (revision 7)", "deployment/shop was restarted (revision 7)", "deployment/shop rolled out revision 7",
    ]);
    expect(t("mystery")).toBe("deployment/shop had a change (mystery) (revision 7)");
  });
  it("an alert merged into it with no recorded start was recorded, not fired", () => {
    expect(lines({ ...bare, children: incident.children }).filter((l) => l.includes("PodNotReady"))).toEqual(["08:24|alert|PodNotReady was recorded as well"]);
  });
  it("a merged alert has no analysis of its own to announce: the agent's stored line is no cause", () => {
    expect(lines({ ...bare, parent_id: 301, rca: "Merged into the incident in this thread (same node)." })).toEqual(["07:55|alert|The alert fired|KubernetesContainerOomKiller, shop"]);
  });
  it("the newest few keep the day they belong to", () => {
    const d = { ...bare, resolved_at: new Date(now.getTime() + 20 * 3600_000).toISOString() };
    expect(eventsOf(d, now, 2).map((e) => `${e.day}|${e.title}`)).toEqual(["Dec 22|The agent posted the cause", "Dec 23|The incident was resolved"]);
    expect(eventsOf(d, now, 9)).toHaveLength(3);
  });
});
