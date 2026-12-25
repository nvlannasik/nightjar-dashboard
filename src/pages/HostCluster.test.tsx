import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { NOW } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { clusterOf, fleet, fleetReal } from "../test/hosts";
import { headline, holdersLede } from "./HostCluster";

type Group = components["schemas"]["HostGroup"];
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => { vi.useRealTimers(); });

const api = (answer: (name: string) => Response = (n) => { const d = clusterOf(n); return d ? json(200, d) : apiError(404, "not_found", "no such cluster"); }) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }),
    "GET /clusters/dev/hosts": () => answer("dev"), "GET /clusters/stg/hosts": () => answer("stg"), "GET /clusters/nope/hosts": () => answer("nope"),
    "GET /clusters/a%20b/hosts": () => answer("a b"),
  });
const open = async (path: string) => { const r = renderApp(path); await screen.findByRole("heading", { level: 1 }); return r; };
const h1 = () => screen.getByRole("heading", { level: 1 });
const dev = fleet.clusters[0]!;
const withAvail = (g: Group, id: string, mi: number): Group => ({ ...g, cards: g.cards.map((c) => (c.id === id ? { ...c, host: { ...c.host!, available_mi: mi } } : c)) });

describe("the headline", () => {
  it("names the control plane host with the least room, and what it carries, only when it holds a lease", () => {
    expect(headline(dev)).toBe("node-b carries most of the control plane and has 154 Mi left");
    // the least room is on a node that holds nothing
    expect(headline(withAvail(dev, "node-c", 90))).toBe("node-c has the least memory left, 90 Mi");
    // it holds one lease of three: that is not most of the control plane
    expect(headline(withAvail({ ...dev, holders: [{ label: "controller-manager", node: "node-b" }, { label: "scheduler", node: "node-a" }, { label: "API VIP", node: "node-a" }] }, "node-a", 20))).toBe("node-a carries most of the control plane and has 20 Mi left");
    expect(headline(withAvail({ ...dev, holders: [{ label: "scheduler", node: "node-c" }, { label: "API VIP", node: "node-a" }, { label: "controller-manager", node: "node-b" }] }, "node-c", 20))).toBe("node-c holds the scheduler and has 20 Mi left");
  });
  it("says 'the least' only when every control plane host was read", () => {
    const old = { ...dev, cards: dev.cards.map((c) => (c.id === "node-a" ? { ...c, host: null } : c)) };
    expect(headline(withAvail(old, "node-c", 90))).toBe("node-c has the least memory left of those that reported, 90 Mi");
    expect(headline(withAvail(dev, "node-c", 90))).toBe("node-c has the least memory left, 90 Mi");
  });
  it("a k3s cluster with one server has no lease holder and no such sentence", () => {
    expect(headline(fleetReal.clusters[0]!)).toBe("node-a runs the control plane and has 640 Mi left");
    expect(holdersLede(fleetReal.clusters[0]!)).toBeNull();
  });
  it("a cluster that did not answer, one with no node, one whose control plane has not reported", () => {
    expect(headline(fleet.clusters[1]!)).toBe("stg did not answer");
    expect(headline({ ...dev, cards: [] })).toBe("No node of dev is known");
    expect(headline({ ...dev, cards: dev.cards.map((c) => ({ ...c, host: null, flags: [{ text: "no devops-vm-agent reports here", tone: "warning" as const }] })) })).toBe("No control plane node of dev reports its memory now");
    expect(headline({ ...dev, cards: dev.cards.filter((c) => !c.control_plane) })).toBe("dev has two nodes and none is known as a control plane");
  });
  it("who holds which role is the lede", () => {
    expect(holdersLede(dev)).toBe("The controller manager and the API address sit on node-b, the scheduler on node-a. They move by themselves, and the memory moves with them.");
    expect(holdersLede({ ...dev, holders: [{ label: "scheduler", node: "node-a" }] })).toMatch(/^The scheduler sits on node-a\./);
    expect(holdersLede({ ...dev, holders: [{ label: "shiny", node: "node-a" }] })).toMatch(/^The shiny sits on node-a\./);
  });
});

describe("the cluster page", () => {
  it("has the headline, the lede, one bar for each control plane host to one scale, in the colours of the design, and their figures in words", async () => {
    api();
    await open("/nodes/c/dev");
    expect(h1()).toHaveTextContent("node-b carries most of the control plane and has 154 Mi left");
    expect(document.title).toBe("dev · Nightjar");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent(/^The controller manager and the API address sit on node-b, the scheduler on node-a\./);
    expect([...document.querySelectorAll(".nj-scene h1 [translate=no], .nj-scene__lede [translate=no]")].map((n) => n.textContent)).toEqual(["node-b", "node-b", "node-a"]);
    const s = screen.getByRole("heading", { name: "Where the control plane's memory goes" }).closest("section")!;
    const bars = [...s.querySelectorAll<HTMLElement>(".nj-meter")];
    expect(bars).toHaveLength(3);
    // node-c has 3792 Mi, node-b and node-a 1839: one scale
    expect(bars.map((b) => (b.parentElement as HTMLElement).style.width)).toEqual(["48.4968%", "48.4968%", "100%"]);
    // the colours are those of the design; the free part is hatched
    expect([...bars[0]!.children].map((i) => i.className)).toEqual(["nj-c1", "nj-c2", "nj-c4", "nj-c5", "nj-c3", "nj-free"]);
    expect(within(s).getByText(/API server 890 Mi, Controller manager 120 Mi, Other pods 602 Mi, etcd 260 Mi, System 240 Mi, Free 154 Mi; its pods may use 1\.7 Gi\./)).toBeInTheDocument();
    expect(within(s).getByText("154 Mi free of 1.8 Gi")).toBeInTheDocument();
    expect([...s.querySelectorAll(".nj-legend li")].map((l) => l.textContent)).toEqual(["API server", "Controller manager", "Other pods", "etcd", "System", "Free"]);
    expect(bars[0]!.closest("div[class=nj-budget]")).not.toBeNull();
  });
  it("a part that is not known has a neutral colour and its own label; k3s takes the first colour", async () => {
    const odd = structuredClone(fleetReal);
    odd.clusters[0]!.cards[0]!.budget!.parts.push({ key: "gpu-driver", label: "GPU driver", mi: 100 });
    api(() => json(200, { group: odd.clusters[0], actions: [], unread: [] }));
    await open("/nodes/c/dev");
    const bar = document.querySelector(".nj-meter")!;
    expect([...bar.children].map((i) => i.className)).toEqual(["nj-c1", "nj-c4", "nj-free", "nj-c0"]);
    expect([...document.querySelectorAll(".nj-legend li")].map((l) => l.textContent)).toEqual(["k3s", "Other pods", "Free", "GPU driver"]);
    // the words under the bar use the names of the legend
    expect(document.querySelector(".nj-budget p")).toHaveTextContent(/^k3s 900 Mi, Other pods 400 Mi, Free 640 Mi, GPU driver 100 Mi;/);
  });
  it("the table of nodes: pods, room, memory left, disk and what Kubernetes says, in words", async () => {
    api();
    await open("/nodes/c/dev");
    const t = within(screen.getByRole("table", { name: "Nodes" }));
    const rows = t.getAllByRole("row").slice(1).map((r) => [...r.querySelectorAll("th,td")].map((c) => c.textContent));
    expect(rows[0]).toEqual(["node-bdev, control plane", "22", "88 Mi", "154 Mi", "76% used", "MemoryPressure"]);
    expect(rows[1]).toEqual(["node-edev, worker", "6", "7.1 Gi", "no report", "no report", "Ready, closed for new pods"]);
    expect(rows[2]![5]).toBe("Ready");
    expect(t.getByRole("link", { name: /^node-b/ })).toHaveAttribute("href", "/nodes/h/node-b");
  });
  it("a cluster that did not answer says so with the reason, and can be asked again", async () => {
    const seen = api();
    await open("/nodes/c/stg");
    expect(h1()).toHaveTextContent("stg did not answer");
    expect(screen.getByText("The agent's reason: did not answer within 12s. No host agent reports from it either.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(/Not everything could be read/)).toBeNull();
    expect(seen.some((s) => s.path === "/clusters/stg/hosts")).toBe(true);
    expect(screen.getByRole("button", { name: "Try now" })).toBeInTheDocument();
  });
  it("an unknown cluster is a 404 with the sleeping bird and the way back", async () => {
    const seen = api();
    await open("/nodes/c/nope");
    expect(h1()).toHaveTextContent("There is no cluster called nope.");
    expect(screen.getByRole("link", { name: "Back to the hosts" })).toHaveAttribute("href", "/nodes");
    expect(document.querySelector(".nj-perch--lone .nj-perch__bird")).not.toBeNull();
    expect(seen.map((s) => s.path)).toContain("/clusters/nope/hosts");
  });
  it("a name with a space is asked for encoded", async () => {
    const seen = api();
    renderApp("/nodes/c/a%20b");
    await waitFor(() => expect(seen.map((s) => s.path)).toContain("/clusters/a%20b/hosts"));
    expect(await screen.findByRole("heading", { level: 1, name: "There is no cluster called a b." })).toBeInTheDocument();
  });
  it("the crumb leads back to the hosts", async () => {
    api();
    await open("/nodes/c/dev");
    expect(within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "Hosts" })).toHaveAttribute("href", "/nodes");
  });
});
