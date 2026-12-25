import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { components } from "../api/schema";
import { json, meOf, mockApi, renderApp } from "../test/harness";
import { allRead, k8sNotRead, noHostRows, notInRegistry, oldSnapshot } from "../test/hostStates";

type S = components["schemas"];
const show = async (fleet: S["Fleet"]) => {
  const g = fleet.clusters[0]!;
  mockApi({
    "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }),
    [`GET /clusters/${g.name}/hosts`]: () => json(200, { group: g, actions: [], unread: fleet.unread }),
  });
  renderApp(`/nodes/c/${g.name}`);
  await screen.findByRole("heading", { level: 1 });
};
const h1 = () => screen.getByRole("heading", { level: 1 });
const rows = () => within(screen.getByRole("table", { name: "Nodes" })).getAllByRole("row").slice(1);

describe("one cluster, state by state", () => {
  it("a snapshot 6 hours old is old in the table and on the bar, as on the Hosts page", async () => {
    const f = oldSnapshot();
    Object.assign(f.clusters[0]!.cards[0]!.host!, { age_seconds: 21_600, stale: true }); // the control plane's too, so that it has a bar
    await show(f);
    expect(rows()[2]).toHaveTextContent("as it was 6 hours ago");
    expect(rows()[2]!.querySelector(".nj-muted")).not.toBeNull();
    expect(rows()[1]).not.toHaveTextContent("as it was");
    expect(document.querySelector("[data-stale] .nj-meter")).not.toBeNull();
    expect(document.querySelector(".nj-budget")).toHaveTextContent(/free of [\d.]+ Gi, as it was 6 hours ago/);
  });
  it("with the host rows unread the head says the control plane's memory could not be read", async () => {
    await show(noHostRows());
    expect(h1()).toHaveTextContent("The memory of dev's control plane could not be read");
  });
  it("a hot disk is hot here too", async () => {
    const f = allRead();
    Object.assign(f.clusters[0]!.cards[0]!.host!, { disk: { total_gi: 58, available_gi: 5, used_pct: 91, tone: "critical" } });
    await show(f);
    expect(rows()[0]!.querySelector(".nj-bad")).toHaveTextContent("91% used");
  });
  it("Kubernetes not read: the table says so, and the cluster is asked again", async () => {
    await show(k8sNotRead());
    expect(h1()).toHaveTextContent("dev did not answer");
    expect(screen.getByRole("button", { name: "Try now" })).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent("not read");
  });
  it("a cluster not in the registry was never asked: the agent's own words, no 'did not answer', no 'Try now'", async () => {
    await show(notInRegistry());
    expect(h1()).toHaveTextContent("The agent has no connection to stg");
    expect(document.body.textContent).not.toMatch(/did not answer/);
    expect(screen.queryByRole("button", { name: "Try now" })).toBeNull();
    expect(screen.getByText(/^The agent's reason: not in the agent's cluster registry/)).toBeInTheDocument();
  });
});
