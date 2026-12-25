import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { components } from "../api/schema";
import { json, meOf, mockApi, renderApp } from "../test/harness";
import { allRead, k8sNotRead, noHostRows, notInRegistry, oldSnapshot } from "../test/hostStates";

type S = components["schemas"];
const history = (lowest: S["LowestBucket"][] = []): S["HostHistory"] => ({ lowest, moved: [], root_disk: null, gaps: [] });
const show = async (fleet: S["Fleet"], opts: { unread?: string[]; history?: S["HostHistory"] | null } = {}) => {
  const host = fleet.clusters[0]!.cards[2]!;
  const hist = opts.history === undefined ? history() : opts.history;
  mockApi({
    "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }),
    [`GET /hosts/${host.id}`]: () => json(200, { host, history: hist, actions: [], unread: opts.unread ?? [] }),
  });
  renderApp(`/nodes/h/${host.id}`);
  await screen.findByRole("heading", { level: 1 });
  return host;
};
const h1 = () => screen.getByRole("heading", { level: 1 });
const pane = () => within(screen.getByRole("complementary", { name: "Details" }));

describe("a host's own page, state by state", () => {
  it("a host Kubernetes does not list: the pane says it is not a node of dev", async () => {
    const f = allRead();
    const c = f.clusters[0]!.cards[2]!;
    c.k8s = null; c.pods = null;
    c.flags = [{ text: "not a node of this cluster", tone: "warning" }];
    await show(f);
    expect(pane().getByText("Kubernetes says").nextElementSibling).toHaveTextContent("it is not a node of dev");
    expect(document.querySelector(".nj-scene__lede")).not.toHaveTextContent("Kubernetes was not read");
  });
  it("nothing moved is not said of a host with no report in these 24 hours", async () => {
    const f = noHostRows();
    await show(f, { history: { lowest: [{ at: "2026-12-20T00:00:00Z", mi: 300 }], moved: [], root_disk: null, gaps: [] } });
    expect(pane().getByText("No report in these 24 hours.")).toBeInTheDocument();
    expect(pane().queryByText(/Nothing moved/)).toBeNull();
  });
  it("all read: no reasons, Kubernetes says Ready, nothing was done is only said about what was read", async () => {
    await show(allRead());
    expect(h1()).toHaveTextContent("node-c has");
    expect(pane().getByText("Kubernetes says").nextElementSibling).toHaveTextContent("Ready");
    expect(screen.getByText("Nothing was done here among the recent actions, and no silence was recorded this week.")).toBeInTheDocument();
    expect(pane().getByText("There is no history yet, so what moved is not known.")).toBeInTheDocument();
  });
  it("no host rows: not 'never reported', and the reason is under the headline", async () => {
    await show(noHostRows(), { unread: ["host snapshots: could not be read", "host actions: could not be read"] });
    expect(h1()).toHaveTextContent("node-c has no report that could be read, Kubernetes knows it");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("No report.");
    expect(screen.getByText("The recent actions could not be read, and no silence was recorded this week.")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/never reported|Nothing was done here this week/);
    expect(pane().getByText("Host agent").nextElementSibling).toHaveTextContent("not read");
  });
  it("Kubernetes not read: said under the headline and in the pane", async () => {
    await show(k8sNotRead());
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("Kubernetes was not read.");
    expect(pane().getByText("Kubernetes says").nextElementSibling).toHaveTextContent("not read");
  });
  it("a snapshot 6 hours old: its flag in words, and a silence that has not ended", async () => {
    await show(oldSnapshot());
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("Its last report is 6 hours old.");
    expect(screen.getByText("Silent for 6 hours")).toBeInTheDocument();
    expect(screen.getByText(/the silence is not over/)).toBeInTheDocument();
  });
  it("a cluster not in the registry: Kubernetes was never asked, and the history could not be read is said, not 'nothing was done'", async () => {
    await show(notInRegistry(), { history: null, unread: ["history: could not be read"] });
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("Kubernetes was not read.");
    expect(screen.getByText("Nothing was done here among the recent actions, and its silences could not be read.")).toBeInTheDocument();
    expect(pane().getByText("The history could not be read.")).toBeInTheDocument();
  });
});
