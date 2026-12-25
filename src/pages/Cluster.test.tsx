import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { inventory, inventoryEmpty, inventoryPartial, ns, oneCluster, wl } from "../test/cluster";

const svc1 = (serves: string) => ({ name: "s", type: "ClusterIP", ports: ["80/TCP"], serves: [serves] });
import { clusterApi } from "../test/clusterApi";
import { json, renderApp } from "../test/harness";

const open = async (path = "/cluster", reads: Parameters<typeof clusterApi>[0] = {}) => {
  const seen = clusterApi(reads);
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1 });
  return { seen, router };
};
const h1 = () => screen.getByRole("heading", { level: 1 });
const picks = () => within(screen.getByRole("navigation", { name: "Namespaces" }));

describe("the night", () => {
  it("says how many workloads of the namespace are ready, and the two things worth knowing", async () => {
    await open();
    await waitFor(() => expect(h1()).toHaveTextContent("shop: four of five workloads are ready"));
    expect(document.title).toBe("Cluster · Nightjar");
    await waitFor(() => expect(screen.getByText("orders-api runs 1.9.0, and Git says 1.8.0. debug-shell was made by hand and is not in Git. One runs on a schedule.")).toBeInTheDocument());
  });

  it("opens on the namespace that is short of pods, and a namespace of its own on ?ns=, and the choice survives a reload", async () => {
    const { router } = await open("/cluster?ns=monitoring");
    expect(h1()).toHaveTextContent("monitoring: all three workloads are ready");
    expect(picks().getByRole("link", { name: /^monitoring/ })).toHaveAttribute("aria-current", "true");
    await userEvent.click(picks().getByRole("link", { name: /^shop/ }));
    expect(router.state.location.search).toBe("?ns=shop");
    expect(router.state.preventScrollReset).toBe(true);
    expect(h1()).toHaveTextContent("shop: four of five");
  });

  it("a namespace with no workload of the four kinds never says nothing runs: it says which kinds are listed", async () => {
    await open("/cluster?ns=sandbox");
    expect(h1()).toHaveTextContent("sandbox: no workload of the kinds listed here");
    expect(screen.getByText("Deployments, StatefulSets, DaemonSets and CronJobs are listed.")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/nothing runs/i);
    expect(screen.getByRole("heading", { name: "Nothing to show here" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("the table says where each workload is reached, and the Services no workload stands behind", async () => {
    const pg = ns("postgresql", [], [{ name: "pg-rw", type: "ClusterIP", ports: ["5432/TCP"], serves: [] }]);
    await open("/cluster?ns=shop");
    const row = within(screen.getByRole("table", { name: "Workloads in shop" })).getAllByRole("row").find((r) => within(r).queryByText("storefront"))!;
    expect(row.querySelector("[data-label='Reached at']")).toHaveTextContent("shop.example");
    expect(row.querySelector("[data-label='Reached at']")).toHaveTextContent("Service storefront, 80/TCP");
    expect(screen.queryByText(/with no workload here/)).toBeNull();
    cleanup();
    await open("/cluster?ns=postgresql", { inventory: () => json(200, { ...inventory, namespaces: [...inventory.namespaces, pg] }) });
    expect(screen.getByText(/^A Service with no workload here: /)).toHaveTextContent("pg-rw (5432/TCP)");
  });

  it("an inventory with no namespace says so", async () => {
    await open("/cluster", { inventory: () => json(200, inventoryEmpty) });
    expect(h1()).toHaveTextContent("dev: no namespace was found");
  });

  it("a scan that stopped says what is missing is not empty", async () => {
    await open("/cluster", { inventory: () => json(200, inventoryPartial) });
    expect(await screen.findByText(/The scan stopped after 6 namespaces, so some are not listed/)).toBeInTheDocument();
  });
});

describe("what nobody counted", () => {
  const unc = { ...inventory, namespaces: [ns("shop", [wl("a", 1, 1, "r/a:1"), wl("b", 1, 1, "r/b:1"), wl("u", null, 2, "r/u:1")], [svc1("u")]), inventory.namespaces[3]!] };
  it("is said in the night, the list, the legend and the map, and only when there is one", async () => {
    await open("/cluster", { inventory: () => json(200, unc) });
    expect(h1()).toHaveTextContent("shop: two of three workloads are ready, one was not counted");
    expect(picks().getByRole("link", { name: /^shop/ })).toHaveTextContent("2 of 3 ready, one not counted");
    expect(document.querySelector(".nj-legend i[data-unit=unread]")).not.toBeNull();
    expect([...document.querySelectorAll(".nj-stand > span")[2]!.children].map((i) => i.getAttribute("data-unit"))).toEqual(["unread", "unread"]);
    await waitFor(() => expect(document.querySelector(".nj-map .nj-node--hatch")).not.toBeNull());
    expect(screen.getByText("hatched: wants pods, and nobody counted them")).toBeInTheDocument();
  });
  it("is not in the legend when every count is there", async () => {
    await open();
    expect(document.querySelector(".nj-legend i[data-unit=unread]")).toBeNull();
  });
});

describe("what the map leaves out", () => {
  it("is said under it, with the count and the kind", async () => {
    await open();
    expect(await screen.findByText("Not drawn: 2 calls between workloads.")).toBeInTheDocument();
  });
});

describe("the namespaces", () => {
  it("each with how many are ready, red only when one is not, system ones last and marked, empty ones saying nothing runs", async () => {
    await open();
    const links = picks().getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["shop4 of 5 ready", "monitoring3 of 3 ready", "devops-tools1 of 1 ready", "sandboxno workload listed", "kube-systemsystem, 2 of 2 ready", "flux-systemsystem, 1 of 1 ready"]);
    expect(links.map((l) => !!l.querySelector(".nj-bad"))).toEqual([true, false, false, false, false, false]);
    expect(links[0]).toHaveAccessibleName("shop, 4 of 5 ready");
  });

  it("an empty ?ns= is as if it were not there", async () => {
    await open("/cluster?ns=");
    expect(h1()).toHaveTextContent("shop: four of five");
    expect(screen.queryByText(/There is no namespace called/)).toBeNull();
  });

  it("an unknown namespace falls back to the one the page picks, and says so", async () => {
    await open("/cluster?ns=nope");
    expect(h1()).toHaveTextContent("shop: four of five");
    expect(screen.getByText(/There is no namespace called nope in dev, so this is shop\./)).toBeInTheDocument();
  });
});

describe("the clusters", () => {
  it("the switch is there with more than one, and a link to each", async () => {
    await open();
    const sw = within(screen.getByRole("group", { name: "Cluster" }));
    expect(sw.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual([["dev", "/cluster?cluster=dev", "true"], ["stg", "/cluster?cluster=stg", null]]);
  });

  it("is not there with one", async () => {
    await open("/cluster", { clusters: oneCluster });
    expect(screen.queryByRole("group", { name: "Cluster" })).toBeNull();
  });

  it("the cluster stays in the address when a namespace is chosen", async () => {
    const { router } = await open("/cluster?cluster=dev");
    await userEvent.click(picks().getByRole("link", { name: /^monitoring/ }));
    expect(router.state.location.search).toBe("?cluster=dev&ns=monitoring");
  });

  it("an unknown cluster is a page that says so, with the way back, and no read of it", async () => {
    const { seen } = await open("/cluster?cluster=nope");
    expect(h1()).toHaveTextContent("No cluster is called nope");
    expect(screen.getByText("The agent reads: dev, stg.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the cluster" })).toHaveAttribute("href", "/cluster");
    expect(seen.filter((s) => s.path.includes("/nope/"))).toEqual([]);
  });

  it("one that does not answer says why in the night, keeps the switch, and the other cluster works", async () => {
    const { router } = await open("/cluster?cluster=stg");
    expect(h1()).toHaveTextContent("The cluster stg could not be read");
    expect(screen.getByText("The agent could not read it: stg did not answer within 10s")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    const sw = within(screen.getByRole("group", { name: "Cluster" }));
    expect(sw.getByRole("link", { name: "stg" })).toHaveAttribute("aria-current", "true");
    await userEvent.click(sw.getByRole("link", { name: "dev" }));
    expect(router.state.location.search).toBe("?cluster=dev");
    await waitFor(() => expect(h1()).toHaveTextContent("shop: four of five"));
  });
});
