import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { fleet } from "../test/hosts";
import { k8sNotRead } from "../test/hostStates";

type Row = components["schemas"]["IncidentRow"];
const row = (id: number, alertname: string, namespace: string | null, stage: Row["progress"]["stage"] = "needs_you"): Row => ({
  id, alertname, namespace, cluster: "dev", severity: "critical", root_cause: null, headline: null, cause: null, created_at: "2026-12-22T08:00:00Z",
  fired_at: null, resolved_at: null, progress: { stage, until: null },
});
const page = (items: Row[]) => ({ items, total: items.length, capped: false, has_more: false, clusters: [] });

const OPEN = [
  row(1, "SettlementWorkerDown", "shop", "checking"), row(2, "DiskFull", "node-b", "held"), row(3, "KubePodCrashLooping", "shop"),
  row(4, "HighErrorRate", "shop", "no_fix"), row(5, "CertificateExpiringSoon", "gateway", "applying"), row(6, "QueueBacklog", "shop", "cleared"),
  row(7, "TargetDown", "monitoring"),
];

type Ask = (q: URLSearchParams) => Response | Promise<Response>;
const found = (...r: Row[]) => json(200, page(r));
/** A signed-in admin at the account page (which reads nothing but the count), and an API that answers the finder's two questions. */
function setup(ask: Ask = (q) => (q.get("q") ? found(row(9, "OrdersApiLatency", "shop", "cleared")) : found()), role: "admin" | "read_only" = "admin", hosts: unknown = fleet) {
  const asked: URLSearchParams[] = [];
  const seen = mockApi({
    "GET /auth/me": () => json(200, meOf({ role })),
    "GET /incidents/open-count": () => json(200, { count: 7, capped: false }),
    "GET /hosts": () => json(200, hosts),
    "GET /incidents": (req) => {
      const q = new URL(req.url).searchParams;
      asked.push(q);
      return q.get("state") === "open" ? found(...OPEN) : ask(q);
    },
  });
  return { seen, asked, router: renderApp("/account") };
}
const ctrlK = () => userEvent.keyboard("{Control>}k{/Control}");
const opened = async () => {
  await screen.findByRole("heading", { level: 1, name: /Alice/ });
  await ctrlK();
  return screen.findByRole("dialog", { name: "Find anything" });
};
const options = () => screen.getAllByRole("option").map((o) => o.textContent);
const headings = () => [...document.querySelectorAll("[cmdk-group-heading]")].map((h) => h.textContent);
const input = () => screen.getByRole("combobox", { name: "Find anything" });

describe("the finder", () => {
  it("opens with Ctrl K and with Command K, wherever the focus is, and lists what the role may do", async () => {
    setup();
    const d = await opened();
    expect(within(d).getByText("Pages")).toBeInTheDocument();
    expect(options()).toEqual(expect.arrayContaining(["Overview", "Incidents", "Postmortems", "Digests", "People", "Users", "Account", "Dark theme", "Light theme", "Follow the device", "Sign out"]));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.keyboard("{Meta>}k{/Meta}");
    expect(await screen.findByRole("dialog", { name: "Find anything" })).toBeInTheDocument();
  });
  it("a reader is not offered Users", async () => {
    setup(undefined, "read_only");
    await screen.findByRole("heading", { level: 1 });
    await ctrlK();
    await screen.findByRole("dialog");
    expect(options()).not.toContain("Users");
    expect(options()).not.toContain("People");
    expect(options()).toContain("Account");
  });
  it("gives the focus back to what had it when it closes without going anywhere", async () => {
    setup();
    await screen.findByRole("heading", { level: 1, name: /Alice/ });
    const find = screen.getByRole("button", { name: /Find anything .+/ });
    find.focus();
    await userEvent.keyboard("{Control>}k{/Control}");
    await screen.findByRole("dialog");
    await waitFor(() => expect(input()).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(find).toHaveFocus());
  });
  it("makes no request until it is opened, and opens empty every time", async () => {
    const { seen } = setup();
    await screen.findByRole("heading", { level: 1, name: /Alice/ });
    expect(seen.some((s) => s.path === "/incidents")).toBe(false);
    await ctrlK();
    await screen.findByRole("dialog");
    await userEvent.type(input(), "dark");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await ctrlK();
    await screen.findByRole("dialog");
    expect(input()).toHaveValue("");
    expect(seen.some((s) => s.path === "/incidents")).toBe(true);
  });
  it("lists at most five open incidents, those that wait for you first, each with its title and where it is", async () => {
    setup();
    await opened();
    await waitFor(() => expect(options()).toContain("Kube pod crash looping in shopNeeds you"));
    const group = [...document.querySelectorAll("[cmdk-group]")].find((g) => g.querySelector("[cmdk-group-heading]")?.textContent === "Open incidents")!;
    const open = [...group.querySelectorAll("[cmdk-item]")].map((o) => o.textContent);
    expect(open.slice(0, 2)).toEqual(["Kube pod crash looping in shopNeeds you", "Target down in monitoringNeeds you"]);
    expect(open).toHaveLength(5);
    // a row that is cut has its whole text as its title
    const first = group.querySelector("[cmdk-item]")!;
    expect(first.getAttribute("title")).toBe("Kube pod crash looping in shop, Needs you");
    expect(headings()).toEqual(["Open incidents", "Pages", "Do"]);
    expect(options()).not.toEqual(expect.arrayContaining([expect.stringMatching(/Queue backlog/)]));
  });
  it("filters the pages and the commands by every word typed, in any case", async () => {
    setup();
    await opened();
    await userEvent.type(input(), "DARK th");
    expect(options()).toEqual(["Dark theme"]);
    await userEvent.clear(input());
    await userEvent.type(input(), "the dev");
    expect(options()).toEqual(["Follow the device"]);
  });
  it("Enter goes to the first thing, and the finder closes with the move", async () => {
    const { router } = setup();
    await opened();
    await userEvent.type(input(), "users");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/users"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("closes when the page changes by any other way", async () => {
    const { router } = setup();
    await opened();
    await act(() => router.navigate("/more"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("a click on an open incident opens it", async () => {
    const { router } = setup();
    await opened();
    await userEvent.click(await screen.findByRole("option", { name: /Kube pod crash looping/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/incidents/3"));
  });
  it("the commands: themes and sign-out", async () => {
    setup();
    await opened();
    await userEvent.click(screen.getByRole("option", { name: "Dark theme" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await ctrlK();
    await userEvent.click(await screen.findByRole("option", { name: "Follow the device" }));
    expect(document.documentElement).not.toHaveAttribute("data-theme");
  });
  it("does nothing while another dialog is open, nor from a field whose suggestions are open", async () => {
    setup();
    await screen.findByRole("heading", { level: 1, name: /Alice/ });
    const other = document.body.appendChild(document.createElement("div"));
    other.setAttribute("role", "dialog");
    await ctrlK();
    expect(screen.queryByRole("dialog", { name: "Find anything" })).toBeNull();
    other.remove();
    const box = document.body.appendChild(document.createElement("input"));
    box.setAttribute("aria-expanded", "true");
    box.focus();
    await ctrlK();
    expect(screen.queryByRole("dialog")).toBeNull();
    box.setAttribute("aria-expanded", "false");
    await ctrlK();
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    box.remove();
  });
});

describe("the finder's search", () => {
  it("asks the server from the third character on, once the typing stops, and lists what it found whatever the title says", async () => {
    const { asked } = setup();
    await opened();
    await userEvent.type(input(), "po");
    await new Promise((r) => setTimeout(r, 400));
    expect(asked.some((q) => q.has("q"))).toBe(false);
    await userEvent.type(input(), "d");
    // Found by the text of its analysis: the title does not say "pod", and the finder does not filter it away.
    expect(await screen.findByRole("option", { name: /Orders api latency in shop/ })).toBeInTheDocument();
    expect(headings()).toContain("Incidents");
    // What arrived above the settled choice becomes the choice: Enter goes to the first thing listed.
    expect(screen.getAllByRole("option")[0]).toHaveAttribute("aria-selected", "true");
    expect(asked.filter((q) => q.has("q")).map((q) => q.get("q"))).toEqual(["pod"]);
  });
  it("lists at most eight, and none that the open group already shows", async () => {
    setup((q) => (q.get("q") ? found(...Array.from({ length: 12 }, (_, i) => row(20 + i, `Found${i}`, "shop", "cleared")), OPEN[2]!) : found()));
    await opened();
    await userEvent.type(input(), "shop");
    await waitFor(() => expect(options().filter((o) => o?.startsWith("Found"))).toHaveLength(8));
    expect(options().filter((o) => o?.startsWith("Kube pod crash looping"))).toHaveLength(1);
  });
  it("while a search is out the old results stay and the list says so; the last question's answer wins", async () => {
    const out: Record<string, (r: Response) => void> = {};
    setup((q) => new Promise<Response>((resolve) => { out[q.get("q")!] = resolve; }));
    await opened();
    await userEvent.type(input(), "abc");
    await waitFor(() => expect(out.abc).toBeDefined());
    await act(async () => out.abc!(found(row(30, "AnswerForAbc", "shop", "cleared"))));
    expect(await screen.findByRole("option", { name: /Answer for abc/ })).toBeInTheDocument();
    await userEvent.type(input(), "d");
    await waitFor(() => expect(out.abcd).toBeDefined());
    expect(screen.getByRole("status")).toHaveTextContent("Searching");
    expect(screen.getByRole("option", { name: /Answer for abc/ })).toBeInTheDocument();
    await act(async () => out.abcd!(found(row(31, "AnswerForAbcd", "shop", "cleared"))));
    expect(await screen.findByRole("option", { name: /Answer for abcd/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /^Answer for abc in/ })).toBeNull();
    expect(screen.queryByText("Searching")).toBeNull();
  });
  it("says when nothing matches", async () => {
    setup(() => found());
    await opened();
    await userEvent.type(input(), "zzz");
    expect(await screen.findByText("Nothing matches \u201czzz\u201d.")).toBeInTheDocument();
    expect(screen.queryByRole("option")).toBeNull();
  });
  it("a search that failed says so in the list, and the pages still work", async () => {
    const { router } = setup(() => apiError(503, "unavailable", "down"));
    await opened();
    await userEvent.type(input(), "acc");
    expect(await screen.findByText("The incidents could not be searched.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("option", { name: "Account" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/account"));
  });
});

describe("the finder's order and keys", () => {
  it("with text, the pages and commands that match come first and the incidents after them", async () => {
    const { router } = setup((q) => (q.get("q") ? found(row(40, "UsersApiSlow", "shop", "cleared"), row(41, "DarkModeBroken", "shop", "cleared")) : found()));
    await opened();
    await userEvent.type(input(), "users");
    await screen.findByRole("option", { name: /Users api slow/ });
    expect(options()[0]).toBe("Users");
    expect(headings()).toEqual(["Pages", "Incidents"]);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/users"));
  });
  it("\"dark\" offers the theme on top, above an incident that says dark", async () => {
    setup((q) => (q.get("q") ? found(row(41, "DarkModeBroken", "shop", "cleared")) : found()));
    await opened();
    await userEvent.type(input(), "dark");
    await screen.findByRole("option", { name: /Dark mode broken/ });
    expect(options()[0]).toBe("Dark theme");
    expect(screen.getAllByRole("option")[0]).toHaveAttribute("aria-selected", "true");
  });
  it("nothing typed keeps the open incidents on top", async () => {
    setup();
    await opened();
    await waitFor(() => expect(headings()[0]).toBe("Open incidents"));
    expect(headings()).toEqual(["Open incidents", "Pages", "Do"]);
  });
  it("the arrow key moves the choice down one row and Enter opens that row", async () => {
    const { router } = setup();
    await opened();
    await screen.findByRole("option", { name: /Kube pod crash looping/ });
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getAllByRole("option")[1]).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/incidents/7"));
  });
  it("results that arrive while the choice has been moved do not take it away", async () => {
    const out: Record<string, (r: Response) => void> = {};
    const { router } = setup((q) => new Promise<Response>((resolve) => { out[q.get("q")!] = resolve; }));
    await opened();
    await userEvent.type(input(), "ent");
    await screen.findByRole("option", { name: /Settlement worker down/ });
    expect(options()[0]).toBe("Incidents");
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("option", { name: /Settlement worker down/ })).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(out.ent).toBeDefined());
    await act(async () => out.ent!(found(row(50, "EventsLate", "shop", "cleared"))));
    await screen.findByRole("option", { name: /Events late/ });
    expect(screen.getByRole("option", { name: /Settlement worker down/ })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/incidents/1"));
  });
});

describe("the key's name", () => {
  const find = async () => (await screen.findByRole("button", { name: /Find anything .+/ })).querySelector("kbd")!;
  it("is Ctrl K on most devices and the Command key on Apple's", async () => {
    setup();
    expect(await find()).toHaveTextContent("Ctrl K");
  });
  it("on a Mac", async () => {
    vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    setup();
    expect(await find()).toHaveTextContent("\u2318K");
  });
});

describe("the finder finds hosts", () => {
  it("by what is typed: the id, the cluster, what is left, and goes to the host; asked for only now that the finder is open", async () => {
    const { seen, router } = setup();
    await screen.findByRole("heading", { level: 1, name: /Alice/ });
    expect(seen.some((s) => s.path === "/hosts")).toBe(false);
    await ctrlK();
    await screen.findByRole("dialog", { name: "Find anything" });
    expect(input()).toHaveAttribute("placeholder", "An incident, a host, a page");
    await userEvent.type(input(), "node-b");
    await waitFor(() => expect(headings()).toContain("Hosts"));
    expect(options()).toContain("node-bdev, 154 Mi left");
    await userEvent.clear(input());
    await userEvent.type(input(), "vm-build");
    await waitFor(() => expect(options()).toContain("vm-buildstandalone, 2.9 Gi left, 1 hour ago"));
    await userEvent.click(screen.getByRole("option", { name: /vm-build/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(router.state.location.pathname).toBe("/nodes/h/vm-build");
  });
  it("asks for nothing until something is typed, and says what of a host was not read", async () => {
    const { seen } = setup(undefined, "admin", k8sNotRead());
    await opened();
    expect(seen.some((s) => s.path === "/hosts")).toBe(false);
    await userEvent.type(input(), "node-b");
    await waitFor(() => expect(options()).toContain("node-bdev, 5.3 Gi left, Kubernetes not read"));
  });
  it("a host with no report says so, and a typed word that names no host adds nothing", async () => {
    setup();
    await screen.findByRole("heading", { level: 1, name: /Alice/ });
    await ctrlK();
    await userEvent.type(await screen.findByRole("combobox", { name: "Find anything" }), "vm-build");
    await waitFor(() => expect(options()).toContain("vm-buildstandalone, 2.9 Gi left, 1 hour ago"));
    await userEvent.clear(input());
    await userEvent.type(input(), "node-e");
    await waitFor(() => expect(options()).toContain("node-edev, no report"));
    await userEvent.clear(input());
    await userEvent.type(input(), "zz");
    await waitFor(() => expect(headings()).not.toContain("Hosts"));
  });
});

describe("the finder and a headline", () => {
  it("lists the incident by it and finds it by the alert's name", async () => {
    setup((q) => (q.get("q") ? found({ ...row(9, "OrdersApiLatency", "shop", "cleared"), headline: "Orders answer slowly" }) : found()));
    await opened();
    await userEvent.type(input(), "OrdersApiLatency");
    expect(await screen.findByRole("option", { name: /Orders answer slowly/ })).toHaveTextContent("OrdersApiLatency, shop");
  });
});
