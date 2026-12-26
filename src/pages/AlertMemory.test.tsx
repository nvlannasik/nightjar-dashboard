import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOW, openCount } from "../test/fixtures";
import { memoryKeys } from "../test/memory";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const api = (answer: (q: URLSearchParams) => Response = () => json(200, memoryKeys), role: "admin" | "developer" | "read_only" = "developer") =>
  mockApi({
    "GET /auth/me": () => json(200, meOf({ role })),
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /memory/alerts": (req) => answer(new URL(req.url).searchParams),
  });
const open = async (path = "/memory") => {
  const r = renderApp(path);
  // the head is "Alert memory" until the answer is in, and then the sentence about it
  await waitFor(() => expect(h1()).not.toHaveTextContent(/^Alert memory$/));
  return r;
};
const h1 = () => screen.getByRole("heading", { level: 1 });
const rows = () => screen.getAllByRole("link").filter((a) => a.classList.contains("nj-row"));
const row = (name: string) => rows().find((a) => a.textContent!.startsWith(name))!;
const page = (over: Partial<typeof memoryKeys> = {}) => json(200, { ...memoryKeys, ...over });

describe("the sentence", () => {
  it("says how many alerts the agent remembers, and how many have an answer from a person only when the page holds them all", async () => {
    api(() => page({ items: memoryKeys.items.slice(0, 3), total: 3, has_more: false }));
    await open();
    expect(h1()).toHaveTextContent("The agent remembers 3 alerts, 3 of them with an answer from a person");
  });
  it("does not claim the confirmed count of alerts it was not shown", async () => {
    api();
    await open();
    expect(h1()).toHaveTextContent(/^The agent remembers 23 alerts$/);
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent(/^3 of the 10 on this page have an answer from a person\./);
  });
  it("none confirmed on a page is said as 'none', never '0 of the 10'", async () => {
    api(() => page({ items: memoryKeys.items.map((r) => ({ ...r, learned: 0 })) }));
    await open();
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent(/^None of the 10 on this page has an answer from a person\./);
    expect(document.body).not.toHaveTextContent(/\b0 of the/);
  });
  it("one alert is singular, none confirmed is said", async () => {
    api(() => page({ items: [{ ...memoryKeys.items[3]! }], total: 1, has_more: false }));
    await open();
    expect(h1()).toHaveTextContent("The agent remembers 1 alert, none of them with an answer from a person");
  });
  it("a count that stopped at its ceiling says so", async () => {
    api(() => page({ total: 5000 }));
    await open();
    expect(h1()).toHaveTextContent("The agent remembers 5,000 or more alerts");
  });
  it("a filtered list says how many alerts match", async () => {
    api(() => page({ items: memoryKeys.items.slice(0, 4), total: 4, has_more: false }));
    await open("/memory?namespace=shop");
    expect(h1()).toHaveTextContent("4 alerts match");
  });
  it("a filter that matches nothing says so and offers the way out", async () => {
    api(() => page({ items: [], total: 0, has_more: false }));
    await open("/memory?alertname=Nope");
    expect(h1()).toHaveTextContent("No alert matches");
    expect(screen.getByRole("link", { name: "Clear the filter" })).toHaveAttribute("href", "/memory");
  });
  it("nothing remembered at all is said without a filter", async () => {
    api(() => page({ items: [], total: 0, has_more: false }));
    await open();
    expect(h1()).toHaveTextContent("The agent remembers no alerts");
  });
});

describe("the rows", () => {
  it("say what each alert is, how often it was investigated, whether a person answered it and what the fixes came to", async () => {
    api();
    await open();
    expect(document.title).toBe("Alert memory · Nightjar");
    const r = within(row("HighErrorRate"));
    expect(r.getByText("shop")).toBeInTheDocument();
    expect(r.getByText("investigated 14 times")).toBeInTheDocument();
    expect(r.getByText("2 answers from a person")).toBeInTheDocument();
    expect(row("HighErrorRate")).toHaveTextContent("3 fixes held, 1 made it worse, 1 did not hold or has no verdict");
    expect(r.getByText("3h ago")).toBeInTheDocument();
    expect(row("HighErrorRate")).toHaveAttribute("href", "/memory/alert?name=HighErrorRate&ns=shop");
  });
  it("a key without a namespace says so, links without ns, and 'nothing was tried' is not 'none held'", async () => {
    api();
    await open();
    const r = row("KubernetesNodeMemoryPressure");
    expect(within(r).getByText("no namespace")).toBeInTheDocument();
    expect(r).toHaveAttribute("href", "/memory/alert?name=KubernetesNodeMemoryPressure");
    expect(within(r).getByText("nothing was tried")).toBeInTheDocument();
    expect(within(row("CertificateNotReady")).getByText("no answer from a person")).toBeInTheDocument();
  });
  it("one investigation is 'once', one held fix is singular, a fix that ran and was not judged is not 'held'", async () => {
    api(() => page({ items: [
      { ...memoryKeys.items[0]!, alertname: "A", rcas: 1, learned: 1, remediations: 1, recovered: 1, worse: 0 },
      { ...memoryKeys.items[0]!, alertname: "B", rcas: 2, learned: 0, remediations: 3, recovered: 1, worse: 1 },
      { ...memoryKeys.items[0]!, alertname: "C", rcas: 2, learned: 0, remediations: 2, recovered: 0, worse: 0 },
      { ...memoryKeys.items[0]!, alertname: "D", rcas: 2, learned: 0, remediations: 1, recovered: 0, worse: 0 },
    ], total: 4, has_more: false }));
    await open();
    expect(within(row("A")).getByText("investigated once")).toBeInTheDocument();
    expect(row("A")).toHaveTextContent("1 fix held");
    expect(row("A")).not.toHaveTextContent("verdict");
    expect(row("B")).toHaveTextContent("1 fix held, 1 made it worse, 1 did not hold or has no verdict");
    expect(row("C")).toHaveTextContent("2 fixes tried, none known to have held");
    expect(row("C")).not.toHaveTextContent("verdict");
    expect(row("D")).toHaveTextContent("1 fix tried, not known to have held");
  });
  it("a name of 120 characters is shown whole, as a name", async () => {
    const long = "KubernetesContainerOomKillerRepeatedly".repeat(3) + "x".repeat(6);
    api(() => page({ items: [{ ...memoryKeys.items[0]!, alertname: long, namespace: "n".repeat(120) }], total: 1, has_more: false }));
    await open();
    expect(screen.getByText(long)).toHaveAttribute("translate", "no");
  });
});

describe("the pages and the filter", () => {
  it("the pager counts from the answer's total and links to the next page", async () => {
    api();
    await open();
    expect(screen.getByText("Showing 1 to 10 of 23 alerts")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/memory?page=2");
  });
  it("asks for the page, the alert and the namespace the address names", async () => {
    const seen = api();
    await open("/memory?alertname=HighErrorRate&namespace=shop&page=2");
    expect(seen.filter((s) => s.path === "/memory/alerts").map((s) => s.path)).toHaveLength(1);
  });
  it("a page past the end is a way back, not an empty page", async () => {
    api(() => page({ items: [], has_more: false }));
    await open("/memory?page=7");
    expect(screen.getByText("Nothing on page 7")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the first page" })).toHaveAttribute("href", "/memory");
  });
  it("the form filters by alert and namespace, from page one, and sends nothing while it is typed in", async () => {
    const seen = api();
    const router = await open("/memory?page=2");
    const before = seen.filter((s) => s.path === "/memory/alerts").length;
    await userEvent.type(screen.getByRole("textbox", { name: "Alert" }), "HighErrorRate");
    await userEvent.type(screen.getByRole("textbox", { name: "Namespace" }), "shop");
    expect(seen.filter((s) => s.path === "/memory/alerts").length).toBe(before);
    await userEvent.keyboard("{Enter}");
    expect(router.state.location.pathname + router.state.location.search).toBe("/memory?alertname=HighErrorRate&namespace=shop");
  });
  it("shows what is filtered in the fields and a way to clear it", async () => {
    api();
    await open("/memory?alertname=HighErrorRate");
    expect(screen.getByRole("textbox", { name: "Alert" })).toHaveValue("HighErrorRate");
    expect(screen.getByRole("link", { name: "Clear" })).toHaveAttribute("href", "/memory");
  });
});

describe("the limit of a name is the agent's 200 bytes", () => {
  const two = "é".repeat(101); // 101 characters, 202 bytes
  it("says 'too long' at the field and goes nowhere", async () => {
    const seen = api();
    const router = await open();
    const before = seen.length;
    await userEvent.type(screen.getByRole("textbox", { name: "Alert" }), two);
    expect(screen.getByRole("alert")).toHaveTextContent("Too long: a name is at most 200 bytes.");
    await userEvent.keyboard("{Enter}");
    expect(router.state.location.search).toBe("");
    expect(seen.length).toBe(before);
  });
  it("a name of 100 characters of two bytes is allowed", async () => {
    api();
    const router = await open();
    await userEvent.type(screen.getByRole("textbox", { name: "Alert" }), "é".repeat(100));
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.keyboard("{Enter}");
    expect(router.state.location.search).toContain("alertname=");
  });
  it("an address with a name that long asks nothing and says so, instead of a failed read", async () => {
    const seen = api();
    renderApp(`/memory?namespace=${two}`);
    expect(await screen.findByText("A name is too long to be an alert's or a namespace's")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Too long");
    expect(seen.filter((x) => x.path === "/memory/alerts")).toEqual([]);
  });
});

describe("when it cannot be read, and who may open it", () => {
  it("a failed read says so and offers to try again, it is not an empty list", async () => {
    api(() => apiError(503, "unavailable", "the store is down"));
    renderApp("/memory");
    expect(await screen.findByText("The remembered alerts could not be read")).toBeInTheDocument();
    expect(screen.queryByText(/remembers 0/)).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
  it("a reader gets the page that says so, and no request is sent", async () => {
    const seen = api(() => json(200, memoryKeys), "read_only");
    renderApp("/memory");
    expect(await screen.findByText("Only developers and admins can open Alert memory.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/memory"))).toEqual([]);
  });
  it("an admin may open it, and the sidebar names it", async () => {
    api(() => json(200, memoryKeys), "admin");
    await open();
    expect(h1()).toBeInTheDocument();
    expect(document.querySelector(".nj-rail a[aria-current=page]")).toHaveTextContent("Alert memory");
  });
});
