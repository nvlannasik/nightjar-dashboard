import { within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { incident } from "../../test/fixtures";
import { open, panel, fixedClock } from "../../test/incident";

fixedClock();

describe("recent changes", () => {
  it("lists changes and commits, and says what was not read", async () => {
    await open();
    const p = panel("Recent changes");
    expect(within(p).getByText("spec-change rev 14 · orders-api.image registry.example/orders-api:1.8.0 → registry.example/orders-api:1.9.0")).toBeInTheDocument();
    expect(within(p).getByRole("link", { name: "4f1c2d3" })).toHaveAttribute("href", "https://git.example/shop/deploy/commit/4f1c2d3");
    expect(within(p).getByText("Not read: git history of HelmRelease/checkout-gateway: timed out")).toBeInTheDocument();
  });
  it("a commit URL with a javascript: scheme is text", async () => {
    const c = incident.changes!;
    await open({ ...incident, changes: { ...c, commits: [{ ...c.commits[0]!, url: "javascript:alert(1)" }] } });
    expect(within(panel("Recent changes")).queryByRole("link")).toBeNull();
    expect(within(panel("Recent changes")).getByText("4f1c2d3")).toBeInTheDocument();
  });
  it("nothing found is said, and nothing unread adds no line", async () => {
    await open({ ...incident, changes: { changes: [], commits: [], unread: [] } });
    expect(within(panel("Recent changes")).getByText("No changes found in the sources that were read.")).toBeInTheDocument();
    expect(within(panel("Recent changes")).queryByText(/Not read/)).toBeNull();
  });
  it("a change in the TypeScript shape, with no diff, still renders", async () => {
    const c = incident.changes!;
    await open({ ...incident, changes: { ...c, changes: [{ ...c.changes[0]!, diff: undefined as never, at: "not a date" }] } });
    expect(within(panel("Recent changes")).getByText("spec-change rev 14")).toBeInTheDocument();
  });
});

describe("related alerts, feedback and usage", () => {
  it("related alerts link to their pages, with their state", async () => {
    await open();
    const p = panel("Related alerts");
    expect(within(p).getByRole("link", { name: "HighErrorRate" })).toHaveAttribute("href", "/incidents/114");
    expect(within(p).getByText("checkout-gateway")).toBeInTheDocument();
    expect(within(p).getByText("firing")).toBeInTheDocument();
    expect(within(p).getByText("resolved")).toBeInTheDocument();
  });
  it("'Started' is when the alert fired; a child with no recorded start says 'recorded' beside the time it was", async () => {
    await open();
    const cells = [...panel("Related alerts").querySelectorAll<HTMLElement>('td[data-label="Started"]')];
    expect(cells[0]).toHaveTextContent(/^33m ago$/);
    expect(cells[1]).toHaveTextContent(/^recorded 36m ago$/);
    expect(cells[0]!.querySelector("time")).toHaveAttribute("datetime", new Date(incident.children[0]!.fired_at!).toISOString());
  });
  it("feedback is a row toned by its outcome", async () => {
    await open();
    expect(within(panel("On-call feedback")).getByText("Rolled back to 1.8.0")).toBeInTheDocument();
    expect(document.querySelector("#feedback tbody tr")).toHaveAttribute("data-tone", "ok");
  });
  it("usage lists each backend, with the unpriced and the silent ones said so", async () => {
    await open();
    const p = panel("LLM usage");
    expect(within(p).getByText("$0.42 on priced backends")).toBeInTheDocument();
    expect(within(p).getByText("not priced")).toBeInTheDocument();
    expect(within(p).getAllByText("not reported")).toHaveLength(2);
  });
});
