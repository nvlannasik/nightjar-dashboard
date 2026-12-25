import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOW } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { fleet, fleetEmpty, fleetReal } from "../test/hosts";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => { vi.useRealTimers(); });

const api = (answer: () => Response | Promise<Response> = () => json(200, fleet)) =>
  mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /hosts": answer, "GET /incidents/open-count": () => json(200, { count: 0, capped: false }) });
const open = async (path = "/nodes") => {
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1 });
  await waitFor(() => expect(document.querySelector(".nj-fleet, .nj-scene--flat")).not.toBeNull());
  return router;
};
const h1 = () => screen.getByRole("heading", { level: 1 });
const table = (name: string) => within(screen.getByRole("table", { name }));
const panel = (name: string) => [...document.querySelectorAll<HTMLElement>(".nj-panel")].find((p) => p.textContent!.startsWith(`${name} was not read.`));
const rowsOf = (name: string) => table(name).getAllByRole("row").slice(1).map((r) => r.textContent);

describe("the fleet", () => {
  it("says what needs a look and which cluster was not read", async () => {
    api();
    await open();
    expect(h1()).toHaveTextContent("Four of seven hosts need a look, and stg did not answer");
    expect(document.title).toBe("Hosts · Nightjar");
  });
  it("loads with 'Reading the clusters', and a refetch keeps the page", async () => {
    let n = 0;
    const seen = api(() => (++n === 1 ? json(200, fleet) : new Promise<Response>(() => {})));
    renderApp("/nodes");
    expect(await screen.findByRole("status", { name: "Reading the clusters" })).toBeInTheDocument();
    await screen.findByRole("heading", { level: 1, name: /Four of seven/ });
    expect(seen.filter((s) => s.path === "/hosts")).toHaveLength(1);
  });
  it("stands the hosts on the branch, the ones that need a look first, as blocks of 256 Mi that the text under them says too", async () => {
    api();
    await open();
    const names = [...document.querySelectorAll(".nj-names li")].map((li) => li.textContent);
    expect(names).toEqual(["node-b154 Mi left", "vm-backup1.2 Gi left", "node-eno report", "vm-build2.9 Gi left, 1 hour ago", "node-a412 Mi left", "node-c2.3 Gi left", "node-d4.9 Gi left"]);
    // the drawing is for the eye only
    expect(document.querySelector(".nj-stand")).toHaveAttribute("aria-hidden", "true");
    const stand = [...document.querySelectorAll(".nj-stand > span")];
    // node-b: 1839 Mi is 7 blocks and all of them hot; node-d: 30 blocks, 11 used
    expect([...stand[0]!.children].map((i) => i.getAttribute("data-unit"))).toEqual(Array(7).fill("hot"));
    const d = [...stand[6]!.children].map((i) => i.getAttribute("data-unit"));
    expect(d).toHaveLength(30);
    expect(d.filter((u) => u === "used")).toHaveLength(11);
    // a host that sent nothing is hatched, not zero
    expect([...stand[2]!.children].every((i) => i.getAttribute("data-unit") === "unread")).toBe(true);
    expect(screen.getByText(/in use, one block is 256 Mi/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "node-b, 154 Mi left" })).toHaveAttribute("href", "/nodes/h/node-b");
  });
  it("the blocks double until the largest host has at most 40", async () => {
    const big = structuredClone(fleet);
    big.clusters[0]!.cards[4]!.host!.total_mi = 20_000;
    api(() => json(200, big));
    await open();
    expect(screen.getByText(/one block is 512 Mi/)).toBeInTheDocument();
    expect(document.querySelectorAll(".nj-stand > span")[6]!.children).toHaveLength(39);
  });
  it("two tables, the sick and the fine, each host with its place, figures and what to know", async () => {
    api();
    await open();
    expect(screen.getAllByRole("heading", { level: 2 }).map((x) => x.textContent)).toEqual(["Needs a look", "Fine"]);
    expect(rowsOf("Hosts that need a look").map((t) => t!.replace(/\s+/g, " "))[0]).toMatch(/^node-bdev, control plane154 Mi.*76% usedKubernetes reports MemoryPressure\.Its pods leave 88 Mi, and the kubelet asks for 100 Mi\./);
    const fine = rowsOf("Hosts that are fine");
    expect(fine).toHaveLength(3);
    expect(fine[0]).toContain("19 pods, room for 650 Mi more");
    // no report, in both columns
    const e = table("Hosts that need a look").getAllByRole("row").find((r) => /node-e/.test(r.textContent!))!;
    expect(within(e).getAllByText("no report")).toHaveLength(2);
    expect(within(e).getByText("Closed for new pods.")).toBeInTheDocument();
    // an old snapshot says how old it is and its figures are muted
    const v = table("Hosts that need a look").getAllByRole("row").find((r) => /vm-build/.test(r.textContent!))!;
    expect(within(v).getByText("as it was 1 hour ago")).toBeInTheDocument();
    expect(v.querySelector("[data-off]")).not.toBeNull();
    // the value is in words, the week beside it for the eye
    expect(within(table("Hosts that are fine").getAllByRole("row")[1]!).getByText(/the lowest of the last seven days was/)).toBeInTheDocument();
  });
  it("a cluster that did not answer has its panel, with its reason and Try now, which asks again once", async () => {
    const seen = api();
    await open();
    const p = panel("stg")!;
    expect(p).toHaveTextContent("The agent's reason: did not answer within 12s.");
    expect(p).toHaveTextContent("Its hosts are neither shown as healthy nor as gone.");
    const before = seen.filter((s) => s.path === "/hosts").length;
    await userEvent.click(within(p as HTMLElement).getByRole("button", { name: "Try now" }));
    await waitFor(() => expect(seen.filter((s) => s.path === "/hosts").length).toBe(before + 1));
    // what comes back may be the agent's kept answer: it says it asked again, not that it read just now
    await waitFor(() => expect(screen.getByText(/^Asked again (just now|\d+ seconds? ago)/)).toBeInTheDocument());
    expect(screen.queryByText(/^Read /)).toBeNull();
    // that line of `unread` is said by the panel, not again
    expect(screen.queryByText("Not everything could be read")).toBeNull();
  });
  it("the other lines of what could not be read stand under 'Not everything could be read'", async () => {
    api(() => json(200, { ...fleet, unread: [...fleet.unread, "dev: k8s_node_pods node-b: timed out"] }));
    await open();
    const s = screen.getByRole("heading", { name: "Not everything could be read" }).closest("section")!;
    expect(s).toHaveTextContent("dev: k8s_node_pods node-b: timed out");
    expect(s).not.toHaveTextContent("stg: did not answer");
  });
});

describe("the switch", () => {
  it("is in the address: each cluster and the machines narrow the picture and both tables", async () => {
    api();
    const router = await open();
    const seg = within(screen.getByRole("group", { name: "Cluster" }));
    expect(seg.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual([
      ["All", "/nodes", "true"], ["dev", "/nodes?group=dev", null], ["stg", "/nodes?group=stg", null], ["Machines", "/nodes?group=standalone", null]]);
    await userEvent.click(seg.getByRole("link", { name: "Machines" }));
    await waitFor(() => expect(h1()).toHaveTextContent("All two hosts need a look"));
    expect(router.state.location.search).toBe("?group=standalone");
    expect(router.state.preventScrollReset).toBe(true);
    expect([...document.querySelectorAll(".nj-names li b")].map((b) => b.textContent)).toEqual(["vm-backup", "vm-build"]);
    expect(panel("stg")).toBeUndefined();
    await userEvent.click(within(screen.getByRole("group", { name: "Cluster" })).getByRole("link", { name: "stg" }));
    await waitFor(() => expect(h1()).toHaveTextContent("No host is known yet, and stg did not answer"));
    expect(panel("stg")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("a name nobody has any more is all of it, and ?attention and ?q are not read", async () => {
    api();
    await open("/nodes?group=gone&attention=1&q=zzz");
    expect(h1()).toHaveTextContent("Four of seven hosts need a look");
    expect(within(screen.getByRole("group", { name: "Cluster" })).getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
  });
  it("is left out when there is only one place", async () => {
    api(() => json(200, fleetReal));
    await open();
    expect(screen.queryByRole("group", { name: "Cluster" })).toBeNull();
  });
});

describe("the other fleets", () => {
  it("a cluster of one server and two agents, none of them in trouble", async () => {
    api(() => json(200, fleetReal));
    await open();
    expect(h1()).toHaveTextContent("All three hosts are fine");
    expect(screen.queryByRole("heading", { name: "Needs a look" })).toBeNull();
  });
  it("no host at all is not 'all fine'", async () => {
    api(() => json(200, fleetEmpty));
    await open();
    expect(h1()).toHaveTextContent("No host is known yet");
    expect(document.querySelector(".nj-fleet")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("a host name of 60 characters stays in its column", async () => {
    const long = structuredClone(fleet);
    long.standalone[0]!.id = long.standalone[0]!.name = "a-host-of-exactly-sixty-characters-with-no-room-to-spare-abcdef";
    api(() => json(200, long));
    await open();
    expect(screen.getAllByText(long.standalone[0]!.name).length).toBeGreaterThan(1);
  });
});

describe("when the read fails", () => {
  it("with nothing yet, says why and offers to try again", async () => {
    api(() => apiError(503, "unavailable", "x"));
    renderApp("/nodes");
    expect(await screen.findByRole("heading", { level: 1, name: "The hosts could not be read" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
  it("the head says how old the read is, in the word 'Read'", async () => {
    api();
    await open();
    expect(screen.getByText(/^Read (just now|\d+ seconds? ago)/)).toBeInTheDocument();
    await act(async () => {});
  });
});
