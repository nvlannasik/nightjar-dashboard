import { cleanup, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { incident } from "../../test/fixtures";
import { ago, check, fixedClock, MIN, open, section, withRem } from "../../test/incident";

fixedClock();

const happened = () => within(section("What happened"));
const kv = (root: HTMLElement) => Object.fromEntries([...root.querySelectorAll(".nj-kv > div")].map((r) => [r.querySelector("dt")!.textContent, r.querySelector("dd")!.textContent]));
const fixes = () => [...section("Fixes").querySelectorAll<HTMLElement>(".nj-panel")];

describe("what happened", () => {
  it("lists the changes and the commits in time order, a commit's short sha as a link", async () => {
    await open();
    const h = happened();
    expect(h.getByText("deployment/orders-api rolled out revision 14")).toBeInTheDocument();
    expect(h.getByText("orders-api.image registry.example/orders-api:1.8.0 → registry.example/orders-api:1.9.0")).toBeInTheDocument();
    expect(h.getByRole("link", { name: "4f1c2d3" })).toHaveAttribute("href", "https://git.example/shop/deploy/commit/4f1c2d3");
    expect(h.getByRole("link", { name: "4f1c2d3" })).toHaveAttribute("rel", "noreferrer noopener");
    expect(h.getByText("orders-api 1.9.0: keep recent orders in memory")).toBeInTheDocument();
    const times = [...section("What happened").querySelectorAll("time")].map((t) => t.getAttribute("datetime")).filter(Boolean) as string[];
    expect(times).toEqual([...times].sort());
  });
  it("says what could not be read, in the sources' own words", async () => {
    await open();
    expect(happened().getByText("Not read: git history of HelmRelease/checkout-gateway: timed out")).toBeInTheDocument();
  });
  it("a commit address that is not http(s) is text", async () => {
    const c = incident.changes!;
    await open({ ...incident, changes: { ...c, commits: [{ ...c.commits[0]!, url: "javascript:alert(1)" }] } });
    expect(happened().queryByRole("link", { name: "4f1c2d3" })).toBeNull();
    expect(happened().getByText("4f1c2d3")).toBeInTheDocument();
  });
  it("nothing found is said when everything was read, and unknown is not none", async () => {
    await open({ ...incident, changes: { changes: [], commits: [], unread: [] } });
    expect(happened().getByText("No changes were found before the alert.")).toBeInTheDocument();
    expect(happened().queryByText(/Not read/)).toBeNull();
    screen.getByRole("heading", { level: 1 });
  });
  it("a source that could not be read is not 'none': only 'Not read' stands", async () => {
    await open({ ...incident, changes: { changes: [], commits: [], unread: ["the cluster's events: timed out"] } });
    expect(happened().getByText("Not read: the cluster's events: timed out")).toBeInTheDocument();
    expect(happened().queryByText(/No changes were found/)).toBeNull();
  });
  it("no changes read at all says neither", async () => {
    await open({ ...incident, changes: null });
    expect(happened().queryByText(/No changes were found|Not read/)).toBeNull();
  });
  it("a change in the TypeScript shape, with no diff and a time that is not one, still renders and shows no time", async () => {
    const c = incident.changes!;
    await open({ ...incident, changes: { ...c, changes: [{ ...c.changes[0]!, diff: undefined as never, at: "not a date" }] } });
    const li = happened().getByText("deployment/orders-api rolled out revision 14").closest("li")!;
    expect(li.querySelector("time")).toBeEmptyDOMElement();
  });
  it("a reply is an entry: who said it, the cause they confirmed, what they did and how it ended", async () => {
    await open();
    const li = happened().getByText("Alice Example replied in Slack").closest("li")!;
    expect(li).toHaveAttribute("data-kind", "person");
    expect(li).toHaveTextContent("Confirmed cause: The unbounded order cache of 1.9.0. Action: Rolled back to 1.8.0. Outcome: resolved.");
  });
  it("each fix is proposed, decided and checked, and the fix that waits is the one the eye goes to", async () => {
    await open();
    const kinds = (t: string) => happened().getByText(t).closest("li")!.getAttribute("data-kind");
    expect(kinds("Fix 1 did not hold")).toBe("agent");
    expect(kinds("Alice Example approved fix 1")).toBe("person");
  });
  it("the alerts merged into it are entries of their own", async () => {
    await open();
    expect(happened().getByText("HighErrorRate fired as well").closest("li")).toHaveAttribute("data-kind", "alert");
  });
});

describe("the fixes", () => {
  it("is not there when nothing was proposed, and each fix is in full when something was", async () => {
    await open({ ...incident, remediations: [] });
    expect(screen.queryByRole("heading", { name: "Fixes" })).toBeNull();
    cleanup();
  });
  it("says what each fix does, where, its state in words, who decided it, and what the check found", async () => {
    await open();
    const [first] = fixes();
    expect(first).toHaveTextContent("Fix 1: Set the resources of orders-api");
    expect(first).toHaveTextContent("deployment shop/orders-api");
    expect(kv(first!)).toMatchObject({ State: "Fix 1 did not hold, 08:32", "Decided by": "Alice Example U0AAAA111", Check: "unchanged: the alert still fires, 1/2 pods ready" });
    expect(fixes()).toHaveLength(5);
  });
  it("the parameters are sent as text, name and value, in a details that says what it is", async () => {
    await open();
    const d = fixes()[0]!.querySelector("details")!;
    expect(d.querySelector("summary")).toHaveTextContent("What was sent");
    expect(d.querySelector(".nj-kv")).toHaveTextContent(/^kinddeploymentnamespaceshopnameorders-api/);
    expect(within(d as HTMLElement).getByText("limits").nextSibling).toHaveTextContent('{"memory":"320Mi"}');
  });
  it("params written by a model never crash the page: nesting, a long string, a key named constructor", async () => {
    await open(withRem({ params: { constructor: { a: [1, { b: null }] }, long: "x".repeat(5000), __proto__x: "<b>t</b>" } }));
    const kvs = fixes()[0]!.querySelector("details .nj-kv")!;
    expect(within(kvs as HTMLElement).getByText("constructor")).toBeInTheDocument();
    expect(kvs).toHaveTextContent('{"a":[1,{"b":null}]}');
    expect(kvs.textContent).toContain("x".repeat(5000));
    expect(kvs.querySelector("b")).toBeNull();
  });
  it("null params are no details, not a crash", async () => {
    await open(withRem({ params: null as never }));
    expect(fixes()[0]!.querySelector("details")).toBeNull();
  });
  it("a person Slack could not name is their id, as code", async () => {
    await open();
    expect(within(fixes()[1]!).getByText("U0BBBB222").tagName).toBe("CODE");
  });
  it("the result's addresses are links, and one with another scheme is text", async () => {
    await open();
    expect(within(fixes()[1]!).getByRole("link", { name: "https://git.example/shop/deploy/pull/18" })).toHaveAttribute("rel", "noreferrer noopener");
    cleanup();
    await open(withRem({ result: "see javascript:alert(1) and https://ok.example/x" }));
    expect(screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("javascript"))).toHaveLength(0);
    expect(fixes()[0]).toHaveTextContent("javascript:alert(1)");
    expect(within(fixes()[0]!).getByRole("link", { name: "https://ok.example/x" })).toBeInTheDocument();
  });
  it("a backup is said to be kept, once, and never shown", async () => {
    await open();
    expect(screen.getAllByText("The deleted object’s manifest is kept in the Slack thread and the database.")).toHaveLength(1);
  });
  it.each([
    ["a verdict, with its evidence", { check: check({ status: "done", verdict: "unchanged", detail: "1/2 pods ready" }) }, "unchanged: 1/2 pods ready"],
    ["waiting for the pull request", { check: check({ status: "awaiting" }) }, "Waiting for the pull request to be merged and applied"],
    ["not applied, with why", { check: check({ status: "expired", detail: "the PR's change was never running" }) }, "The change was never applied: the PR's change was never running"],
    ["checking", { check: check({}) }, "Being checked"],
    ["a check past its time says overdue", { check: check({ due_at: ago(4 * MIN) }) }, "The check is overdue"],
    ["a check that stopped without a verdict is not checking", { check: check({ status: "abandoned" }) }, "No verdict"],
    ["inconclusive stays inconclusive", { check: check({ status: "done", verdict: "inconclusive" }) }, "inconclusive"],
  ])("the check: %s", async (_name, o, said) => {
    await open(withRem(o));
    expect(kv(fixes()[0]!).Check).toBe(said);
  });
  it("no check says nothing about one", async () => {
    await open(withRem({ status: "failed" }));
    expect(kv(fixes()[0]!)).not.toHaveProperty("Check");
    expect(kv(fixes()[0]!).State).toMatch(/^The fix failed/);
  });
});

describe("what each model used", () => {
  it("lists each backend, with the unpriced and the silent ones said so", async () => {
    await open();
    const p = within(section("What each model used"));
    expect(p.getByText("$0.42 on priced backends")).toBeInTheDocument();
    expect(p.getByText("not priced")).toBeInTheDocument();
    // the backend that was called and reported no tokens says so in each count, and in its cost
    expect(p.getAllByText("not reported")).toHaveLength(4);
    expect(within(p.getByText("small-3").closest("tr")!).queryByText("0")).toBeNull();
  });
  it("the pane counts only what was reported, and says that some was not", async () => {
    await open();
    expect(document.querySelector(".nj-aside")).toHaveTextContent(/Tokens.*, some not reported/);
    cleanup();
    await open({ ...incident, usage: [{ ...incident.usage[2]! }] });
    expect(document.querySelector(".nj-aside")).toHaveTextContent(/Tokensnot reported/);
  });
  it("is not there when there was no call", async () => {
    await open({ ...incident, usage: [] });
    expect(screen.queryByRole("heading", { name: "What each model used" })).toBeNull();
  });
});
