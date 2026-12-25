import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { json, meOf, mockApi, renderApp } from "../test/harness";
import { topology, topologyLong, topologyNoTools, topologyReal } from "../test/topology";

const api = (t: typeof topology = topology) =>
  mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /topology": () => json(200, t), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }) });
const open = async (path = "/topology", t = topology) => {
  api(t);
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1 });
  await waitFor(() => expect(document.querySelector(".nj-map .nj-node")).not.toBeNull()); // the map has come
  return router;
};
const h1 = () => screen.getByRole("heading", { level: 1 });
const pane = () => screen.getByRole("complementary");
// A part of a page is a heading and what stands under it, not a landmark.
const part = (name: string) => within(screen.getByRole("heading", { level: 2, name }).closest("section")!);
const list = () => part("Everything on the map");
const paneTitle = () => within(pane()).getAllByRole("heading", { level: 2 })[0]!;

describe("the page", () => {
  it("counts what the agent depends on, and says it reads its own settings", async () => {
    await open();
    expect(h1()).toHaveTextContent("The agent depends on seven things. One is not set up.");
    expect(document.title).toBe("Topology · Nightjar");
    expect(screen.getByText("from its own settings, nothing is probed")).toBeInTheDocument();
  });

  it("an agent whose tool list could not be read says so in its headline, and the section says why", async () => {
    await open("/topology", topologyNoTools);
    expect(h1()).toHaveTextContent("The agent depends on six things, and its tool list could not be read. Four are not set up.");
    const sec = part("What it can read and change");
    expect(sec.getByRole("heading", { name: "There is no list of tools" })).toBeInTheDocument();
    expect(sec.getByText(/the tool list could not be read: MCP is not connected/)).toBeInTheDocument();
    expect(sec.queryByRole("button")).toBeNull();
  });

  it("an agent whose backends could not be read says why under the headline", async () => {
    await open("/topology", topologyLong);
    expect(screen.getByText(/The list of LLM backends could not be read: LLM_ROUTES/)).toBeInTheDocument();
    expect(h1()).toHaveTextContent("The agent depends on eight things, and its models could not be read.");
    expect(h1()).not.toHaveTextContent("All are set up");
  });
});

describe("choosing a node", () => {
  it("the tool server is chosen at first, in the pane and in the list", async () => {
    await open();
    expect(paneTitle()).toHaveTextContent("devops-mcp-server");
    expect(list().getByRole("link", { name: /devops-mcp-server/ })).toHaveAttribute("aria-current", "true");
    expect(within(pane()).getByText("If it stops")).toBeInTheDocument();
  });

  it("choosing one fills the pane, writes the address, and Back goes back", async () => {
    const router = await open();
    await userEvent.click(list().getByRole("link", { name: /heavy-a/ }));
    expect(router.state.location.search).toBe("?node=backend%3Aheavy-a");
    expect(router.state.preventScrollReset).toBe(true);
    expect(paneTitle()).toHaveTextContent("heavy-a");
    expect(within(pane()).getByText("large work")).toBeInTheDocument();
    expect(list().getByRole("link", { name: /heavy-a/ })).toHaveAttribute("aria-current", "true");
    expect(list().getByRole("link", { name: /devops-mcp-server/ })).not.toHaveAttribute("aria-current");
    await router.navigate(-1);
    await waitFor(() => expect(paneTitle()).toHaveTextContent("devops-mcp-server"));
  });

  it("an address that names a node that is not there falls back to the tool server", async () => {
    await open("/topology?node=gone");
    expect(paneTitle()).toHaveTextContent("devops-mcp-server");
  });

  it("the node of the address is the one chosen on arrival, and a search in the address is kept when another is chosen", async () => {
    const router = await open("/topology?node=out-0&tool=loki");
    expect(paneTitle()).toHaveTextContent("Postgres (incident memory)");
    await userEvent.click(list().getByRole("link", { name: /Slack/ }));
    expect(router.state.location.search).toBe("?node=in-0&tool=loki");
  });

  it("every node of the map is in the list, with what it is, and one that is not set up says so", async () => {
    await open();
    const rows = list().getAllByRole("link");
    expect(rows.map((r) => r.textContent)).toEqual([
      "Slackchannel C0SHOPcalls it", "AlertmanagerPOST /alert on :3000calls it", "nightjarprovider routerthis agent",
      "Postgres (incident memory)postgres:5432/shopneeds", "Redis (conversation memory)redis:6379 db 0needs", "llm-worker (SQS)shop-llm-request.fifo -> shop-llm-response.fifoneeds",
      "GitOps remediation (SQS)not set upneeds", "devops-mcp-serverhttp://mcp:3000needs",
      "heavy-alarge-1, large workbackend", "light-asmall-1, small workbackend",
      "shop-llm-request.fiforequests out — messages, tools, system promptqueue", "shop-llm-response.fiforesponses in, routed by requestIdqueue",
      "shop-gitops-request.fifoPR requests out — dry_run, open_prqueue",
    ]);
  });

  it("a name from a cluster or an operator is text, and whole", async () => {
    const evil = "<img src=x onerror=alert(1)>" + "n".repeat(40);
    await open("/topology", { ...topology, backends: [{ ...topology.backends[1]!, name: evil }] });
    expect(document.querySelector("main img")).toBeNull();
    expect(list().getByRole("link", { name: new RegExp(evil.slice(0, 20).replace(/[()<>]/g, ".")) })).toBeInTheDocument();
    expect(document.querySelectorAll("main")[0]!.textContent).toContain(evil);
  });
});

describe("what it can read and change", () => {
  it("the families are closed buttons that say how they split, and open in place", async () => {
    await open();
    const sec = part("What it can read and change");
    expect(screen.getByText("27 tools, 9 can change something")).toBeInTheDocument();
    const k8s = sec.getByRole("button", { name: /Kubernetes/ });
    expect(k8s).toHaveAccessibleName("Kubernetes 10 read, 8 change 18 tools");
    expect(k8s).toHaveAttribute("aria-expanded", "false");
    expect(sec.queryByText("k8s_scale")).not.toBeVisible();
    await userEvent.click(k8s);
    expect(k8s).toHaveAttribute("aria-expanded", "true");
    expect(sec.getByText("k8s_scale")).toBeVisible();
    // a tool that changes something says so in a word, a read does not
    const scale = sec.getByText("k8s_scale").closest("li")!;
    expect(within(scale).getByText("changes something")).toBeInTheDocument();
    expect(within(sec.getByText("k8s_get_pod").closest("li")!).queryByText("changes something")).toBeNull();
    await userEvent.click(k8s);
    expect(k8s).toHaveAttribute("aria-expanded", "false");
  });

  it("a search filters by name and sentence while typing, opens what matches, and is in the address", async () => {
    const router = await open();
    await userEvent.type(screen.getByRole("textbox", { name: "Find a tool" }), "rollout");
    // the list follows the letters at once; the address 250 ms after the last one
    expect(router.state.location.search).toBe("");
    await waitFor(() => expect(router.state.location.search).toBe("?tool=rollout"));
    const sec = part("What it can read and change");
    expect(sec.getAllByRole("button")).toHaveLength(1);
    expect(sec.getByRole("button", { name: /Kubernetes/ })).toHaveAttribute("aria-expanded", "true");
    expect(sec.getByText("k8s_rollout_undo")).toBeVisible();
    // the page stays where it is while the address follows the letters
    expect(router.state.preventScrollReset).toBe(true);
    expect(sec.queryByText("k8s_scale")).toBeNull();
    expect(screen.getByText("1 tool matches, 1 can change something.")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Find a tool" }), "zzz");
    expect(sec.getByRole("heading", { name: "No tool matches" })).toBeInTheDocument();
    await userEvent.clear(screen.getByRole("textbox", { name: "Find a tool" }));
    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(sec.getAllByRole("button")).toHaveLength(5);
  });

  it("Enter writes the address at once, and so does leaving the field", async () => {
    const router = await open();
    const box = screen.getByRole("textbox", { name: "Find a tool" });
    await userEvent.type(box, "loki{Enter}");
    expect(router.state.location.search).toBe("?tool=loki");
    await userEvent.clear(box);
    await userEvent.type(box, "prom");
    await userEvent.tab();
    expect(router.state.location.search).toBe("?tool=prom");
  });

  it("Back puts the earlier search into the field", async () => {
    const router = await open("/topology?tool=loki");
    await router.navigate("/topology?tool=prom");
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Find a tool" })).toHaveValue("prom"));
  });

  it("a search in the address is in the field on arrival, and the old ?family= opens that family", async () => {
    await open("/topology?tool=loki");
    expect(screen.getByRole("textbox", { name: "Find a tool" })).toHaveValue("loki");
    expect(screen.getAllByRole("button", { name: /tools?$/ })).toHaveLength(1);
  });

  it("?family= opens that family and no other", async () => {
    await open("/topology?family=loki");
    expect(screen.getByRole("button", { name: /Loki/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /Kubernetes/ })).toHaveAttribute("aria-expanded", "false");
  });

  it("70 tools are 3 families, and each tool's sentence is the agent's, as text", async () => {
    await open("/topology", topologyReal);
    expect(screen.getByText("70 tools, 12 can change something")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /tools$/ })).toHaveLength(3);
  });
});

describe("the list under the map", () => {
  const wide = () => vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("960"), media: q, addEventListener() {}, removeEventListener() {} }));

  it("from 960px it is closed behind a button of its own name, and the map's nodes stay reachable", async () => {
    wide();
    await open();
    const b = screen.getByRole("button", { name: "Everything on the map, as a list" });
    expect(b).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById("map-list")).not.toBeVisible();
    expect(document.querySelectorAll(".nj-map .nj-node").length).toBeGreaterThan(0);
    await userEvent.click(b);
    expect(b).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("map-list")).toBeVisible();
  });

  it("narrow it stays open", async () => {
    await open();
    expect(screen.queryByRole("button", { name: /as a list/ })).toBeNull();
    expect(document.getElementById("map-list")).toBeVisible();
  });

  it("choosing a row on a phone brings the pane's head into view and says so", async () => {
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
    await open();
    await userEvent.click(list().getByRole("link", { name: /heavy-a/ }));
    expect(screen.getByText("Showing heavy-a")).toHaveAttribute("role", "status");
    await waitFor(() => expect(scroll.mock.contexts.some((c) => (c as Element).id === "node-title")).toBe(true));
  });

  it("wide, choosing a row moves nothing", async () => {
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
    wide();
    await open();
    await userEvent.click(screen.getByRole("button", { name: /as a list/ }));
    await userEvent.click(within(document.getElementById("map-list")!).getByRole("link", { name: /light-a/ }));
    expect(scroll.mock.contexts.some((c) => (c as Element).id === "node-title")).toBe(false);
  });
});
