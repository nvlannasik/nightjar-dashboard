import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { inventory, inventoryEmpty, inventoryPartial, oneCluster } from "../test/cluster";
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
const rows = () => within(screen.getByRole("table", { name: /^Workloads in/ })).getAllByRole("row").slice(1);

describe("the night", () => {
  it("says how many workloads of the namespace are ready, and the two things worth knowing", async () => {
    await open();
    await waitFor(() => expect(h1()).toHaveTextContent("shop: five of six workloads are ready"));
    expect(document.title).toBe("Cluster · Nightjar");
    await waitFor(() => expect(screen.getByText("orders-api runs 1.9.0, and Git says 1.8.0. debug-shell was made by hand and is not in Git.")).toBeInTheDocument());
  });

  it("opens on the namespace that is short of pods, and a namespace of its own on ?ns=, and the choice survives a reload", async () => {
    const { router } = await open("/cluster?ns=monitoring");
    expect(h1()).toHaveTextContent("monitoring: all three workloads are ready");
    expect(picks().getByRole("link", { name: /^monitoring/ })).toHaveAttribute("aria-current", "true");
    await userEvent.click(picks().getByRole("link", { name: /^shop/ }));
    expect(router.state.location.search).toBe("?ns=shop");
    expect(h1()).toHaveTextContent("shop: five of six");
  });

  it("an empty namespace says nothing runs, and why that is true", async () => {
    await open("/cluster?ns=sandbox");
    expect(h1()).toHaveTextContent("sandbox: nothing runs here");
    expect(screen.getByText("No Deployment, StatefulSet, DaemonSet or CronJob stands in it.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Nothing to show here" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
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

describe("the namespaces", () => {
  it("each with how many are ready, red only when one is not, system ones last and marked, empty ones saying nothing runs", async () => {
    await open();
    const links = picks().getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["shop5 of 6 ready", "monitoring3 of 3", "devops-tools1 of 1", "sandboxnothing runs", "kube-systemsystem, 2 of 2", "flux-systemsystem, 1 of 1"]);
    expect(links.map((l) => !!l.querySelector(".nj-bad"))).toEqual([true, false, false, false, false, false]);
    expect(links[0]).toHaveAccessibleName("shop, 5 of 6 ready");
  });

  it("an unknown namespace falls back to the one the page picks, and says so", async () => {
    await open("/cluster?ns=nope");
    expect(h1()).toHaveTextContent("shop: five of six");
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
    await waitFor(() => expect(h1()).toHaveTextContent("shop: five of six"));
  });
});
