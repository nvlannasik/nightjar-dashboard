import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ago, check, MIN, open, row, fixedClock, verdictCell, withRem } from "../../test/incident";

fixedClock();

describe("the verdict cell", () => {
  it("a verdict is a toned badge with its evidence, and the row takes its tone", async () => {
    await open();
    expect(verdictCell()).toHaveTextContent("unchangedthe alert still fires, 1/2 pods ready");
    expect(within(verdictCell()).getByText("unchanged")).toHaveAttribute("data-tone", "warning");
    expect(row()).toHaveAttribute("data-tone", "warning");
  });
  it("waiting for the PR", async () => {
    await open(withRem({ check: check({ status: "awaiting" }) }));
    expect(verdictCell()).toHaveTextContent("waiting for the PRverification starts once Flux runs the change");
    expect(row()).not.toHaveAttribute("data-tone");
  });
  it("not applied, with why", async () => {
    await open(withRem({ check: check({ status: "expired", detail: "the PR's change was never running" }) }));
    expect(verdictCell()).toHaveTextContent("not appliedthe PR's change was never running");
  });
  it("checking says when to look again, and the row has no tone while it is unfinished", async () => {
    await open(withRem({ check: check({}) }));
    expect(verdictCell()).toHaveTextContent("checkingnext check in 4m");
    expect(row()).not.toHaveAttribute("data-tone");
  });
  it("a check past its time says overdue instead of counting backwards", async () => {
    await open(withRem({ check: check({ due_at: ago(4 * MIN) }) }));
    expect(verdictCell()).toHaveTextContent("checkingcheck overdue");
  });
  it("a check that stopped without a verdict is not 'checking'", async () => {
    await open(withRem({ check: check({ status: "abandoned" }) }));
    expect(verdictCell()).toHaveTextContent("no verdict");
    expect(verdictCell()).not.toHaveTextContent("checking");
  });
  it("no check is a dash, and the row falls back to the status", async () => {
    await open(withRem({ status: "failed" }));
    expect(verdictCell()).toHaveTextContent("—");
    expect(row()).toHaveAttribute("data-tone", "critical");
  });
  it("inconclusive carries no tone", async () => {
    await open(withRem({ check: check({ status: "done", verdict: "inconclusive" }) }));
    expect(within(verdictCell()).getByText("inconclusive")).not.toHaveAttribute("data-tone");
    expect(row()).not.toHaveAttribute("data-tone");
  });
  it("a worse verdict tones the row critical over a green status", async () => {
    await open(withRem({ check: check({ status: "done", verdict: "worse" }) }));
    expect(row()).toHaveAttribute("data-tone", "critical");
    expect(within(row()).getByText("succeeded")).toHaveAttribute("data-tone", "ok");
  });
});

describe("the remediation table", () => {
  it("names the column for who decided: a rejection is a decision too", async () => {
    await open();
    expect(screen.getByRole("columnheader", { name: "Decided by" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Approved by" })).toBeNull();
  });
  it("names the people, lists params as key = value, and links a result's URL", async () => {
    await open();
    const rows = document.querySelectorAll<HTMLElement>("#remediation tbody tr");
    expect(rows).toHaveLength(5);
    expect(within(rows[0]!).getByText("Alice Example")).toBeInTheDocument();
    expect(rows[0]!.querySelector("dl.kv")).toHaveTextContent(/^kinddeploymentnamespaceshopnameorders-api/);
    expect(within(rows[0]!).getByText("limits").nextSibling).toHaveTextContent('{"memory":"320Mi"}');
    expect(within(rows[1]!).getByText("U0BBBB222")).toBeInTheDocument();
    expect(within(rows[1]!).getByRole("link", { name: "https://git.example/shop/deploy/pull/18" })).toHaveAttribute("rel", "noreferrer noopener");
  });
  it("a result with a javascript: URL is text", async () => {
    await open(withRem({ result: "see javascript:alert(1) and https://ok.example/x" }));
    expect(screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("javascript"))).toHaveLength(0);
    expect(row()).toHaveTextContent("javascript:alert(1)");
    expect(within(row()).getByRole("link", { name: "https://ok.example/x" })).toBeInTheDocument();
  });
  it("a backup is said to be kept, and never shown", async () => {
    await open();
    expect(screen.getAllByText("The deleted object’s manifest is kept in the Slack thread and the database.")).toHaveLength(1);
  });
  it("params written by a model never crash the page: nesting, a long string, a key named constructor", async () => {
    const params = { constructor: { a: [1, { b: null }] }, long: "x".repeat(5000), __proto__x: "<b>t</b>" };
    await open(withRem({ params }));
    const kv = row().querySelector("dl.kv")!;
    expect(within(kv as HTMLElement).getByText("constructor")).toBeInTheDocument();
    expect(kv).toHaveTextContent('{"a":[1,{"b":null}]}');
    expect(kv.textContent).toContain("x".repeat(5000));
    expect(kv.querySelector("b")).toBeNull();
  });
  it("null params are an empty list, not a crash", async () => {
    await open(withRem({ params: null as never }));
    expect(row().querySelector("dl.kv")).toBeNull();
  });
});
