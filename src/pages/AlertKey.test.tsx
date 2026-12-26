import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fmtWhen } from "../lib/format";
import { NOW, openCount } from "../test/fixtures";
import { memoryKey, memoryKeyEmpty } from "../test/memory";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

type Detail = typeof memoryKey;
const api = (answer: (q: URLSearchParams) => Response = () => json(200, memoryKey), role: "admin" | "developer" | "read_only" = "developer") =>
  mockApi({
    "GET /auth/me": () => json(200, meOf({ role })),
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /memory/alerts/key": (req) => answer(new URL(req.url).searchParams),
  });
const URL_OF = "/memory/alert?name=HighErrorRate&ns=shop";
const open = async (path = URL_OF) => {
  renderApp(path);
  await waitFor(() => expect(h1()).toHaveTextContent(/investigated|holds nothing|no investigation|no alert|could not/i));
};
const h1 = () => screen.getByRole("heading", { level: 1 });
const sec = (name: string) => within(screen.getByRole("heading", { level: 2, name }).closest("section")!);
const pane = () => within(screen.getByRole("complementary", { name: "What the model reads" }));
const body = (o: Partial<Detail>): Detail => ({ ...memoryKey, ...o });

describe("the sentence", () => {
  it("says what is known: how often it was investigated and how often a person confirmed it", async () => {
    api(() => json(200, body({ rcas: Array.from({ length: 14 }, (_, i) => ({ ...memoryKey.rcas[0]!, incident_id: 500 - i })) })));
    await open();
    expect(h1()).toHaveTextContent("HighErrorRate in shop: investigated 14 times, confirmed twice");
    expect(document.title).toBe("HighErrorRate in shop · Nightjar");
  });
  it("once, never confirmed, no namespace", async () => {
    api(() => json(200, body({ namespace: null, learned: [], rcas: [memoryKey.rcas[0]!] })));
    await open("/memory/alert?name=HighErrorRate");
    expect(h1()).toHaveTextContent("HighErrorRate with no namespace: investigated once, not confirmed by a person");
  });
  it("a tier that is as long as the agent's bound may hold more, and is not counted as if it were all", async () => {
    api(() => json(200, body({ rcas: Array.from({ length: 20 }, (_, i) => ({ ...memoryKey.rcas[0]!, incident_id: 500 - i })) })));
    await open();
    expect(h1()).toHaveTextContent("investigated at least 20 times");
    expect(pane().getByText("First seen").nextSibling).toHaveTextContent(`${fmtWhen("2026-12-22T06:00:00Z", new Date(NOW))} or earlier`);
  });
  it("a key nothing is stored for says so, it is not 'investigated 0 times'", async () => {
    api(() => json(200, memoryKeyEmpty));
    await open("/memory/alert?name=Watchdog");
    expect(h1()).toHaveTextContent("Watchdog with no namespace: the agent holds nothing for it");
    expect(h1()).not.toHaveTextContent("0 times");
  });
});

describe("what a person confirmed, what was tried, what it concluded", () => {
  it("lists each confirmation as a link to its incident, with the cause, the action, the outcome and who", async () => {
    api();
    await open();
    const l = sec("What a person confirmed");
    const a = l.getByRole("link", { name: /orders-api returned response version 2/ });
    expect(a).toHaveAttribute("href", "/incidents/412");
    expect(a).toHaveTextContent("Incident #412 · Rolled orders-api back to 1.8.0 · outcome: resolved · confirmed by Rina Example");
    // a confirmation with no action, no outcome and no known person says only what it has
    expect(l.getByRole("link", { name: /lowered to 50 ms/ })).toHaveTextContent(/^The gateway's timeout was lowered to 50 ms by a config changeIncident #377/);
    expect(l.getByRole("link", { name: /lowered to 50 ms/ })).not.toHaveTextContent("confirmed by");
  });
  const answers = [
    { ...memoryKey.learned[0]! },
    { ...memoryKey.learned[0]!, incident_id: 390, confirmed_root_cause: "a cause nobody could fix", outcome: "unresolved", by: { id: "U0EXAMPLE1", name: "Rina Example" } },
    { ...memoryKey.learned[0]!, incident_id: 380, confirmed_root_cause: null, outcome: "resolved" },
  ];
  it("counts as confirmed only an answer with a cause whose outcome is not 'unresolved'; the others have no green mark and say who recorded them", async () => {
    api(() => json(200, body({ learned: answers })));
    await open();
    const l = sec("What a person confirmed");
    expect(l.getAllByRole("link")).toHaveLength(3);
    expect(document.querySelectorAll("main .nj-line .nj-good")).toHaveLength(1);
    const unresolved = l.getByRole("link", { name: /a cause nobody could fix/ });
    expect(unresolved).toHaveTextContent("outcome: unresolved · recorded by Rina Example");
    expect(unresolved.querySelector(".nj-good")).toBeNull();
    expect(l.getByRole("link", { name: /No cause was written/ })).toHaveTextContent("outcome: resolved · recorded by Rina Example");
    expect(l.getAllByRole("link")[0]).toHaveTextContent("confirmed by Rina Example");
  });
  it("the sentence counts the confirmed answers only", async () => {
    api(() => json(200, body({ learned: answers, rcas: [memoryKey.rcas[0]!] })));
    await open();
    expect(h1()).toHaveTextContent("HighErrorRate in shop: investigated once, confirmed once");
  });
  it("and says when a person answered and confirmed nothing", async () => {
    api(() => json(200, body({ learned: answers.slice(1), rcas: [memoryKey.rcas[0]!] })));
    await open();
    expect(h1()).toHaveTextContent("HighErrorRate in shop: investigated once, answered by a person, no cause confirmed");
  });
  it("a full tier of answers may hold more confirmed ones than it shows", async () => {
    const full = Array.from({ length: 20 }, (_, i) => ({ ...answers[i % 3]!, incident_id: 500 - i }));
    api(() => json(200, body({ learned: full, rcas: [memoryKey.rcas[0]!] })));
    await open();
    expect(h1()).toHaveTextContent("confirmed at least 7 times");
  });
  it("a confirmation with no written cause says so", async () => {
    api(() => json(200, body({ learned: [{ ...memoryKey.learned[0]!, confirmed_root_cause: null }] })));
    await open();
    expect(sec("What a person confirmed").getByText("No cause was written")).toBeInTheDocument();
  });
  it("says in words what each fix came to, with its date, and 'not known' for a verdict this page does not know", async () => {
    api(() => json(200, body({ remediations: [
      ...memoryKey.remediations,
      { incident_id: 300, summary: "Drain node-b", status: "succeeded", verdict: "recovered", created_at: "2026-12-01T09:00:00Z" },
      { incident_id: 299, summary: "Cordon node-c", status: "succeeded", verdict: "unchanged", created_at: "2026-12-01T09:00:00Z" },
      { incident_id: 298, summary: "Uncordon node-d", status: "succeeded", verdict: null, created_at: "2026-12-01T09:00:00Z" },
      { incident_id: 296, summary: "Evict node-f", status: "succeeded", verdict: "inconclusive", created_at: "2026-12-01T09:00:00Z" },
      { incident_id: 297, summary: "Taint node-e", status: "succeeded", verdict: "sideways", created_at: "2026-12-01T09:00:00Z" },
    ] })));
    await open();
    const t = sec("What was tried");
    const line = (n: string) => t.getByRole("link", { name: new RegExp(n) });
    expect(line("GATEWAY_TIMEOUT_MS")).toHaveTextContent("Held");
    expect(line("Restart shop/orders-api")).toHaveTextContent("Made it worse");
    expect(line("Scale shop/orders-api")).toHaveTextContent("Failed or cut off, see the incident");
    expect(line("Cordon node-c")).toHaveTextContent("Did not hold");
    expect(line("Uncordon node-d")).toHaveTextContent("No verdict");
    expect(line("Evict node-f")).toHaveTextContent("No verdict");
    expect(line("Taint node-e")).toHaveTextContent("Result not known to this page");
    expect(line("GATEWAY_TIMEOUT_MS")).toHaveAttribute("href", "/incidents/424");
  });
  it("no fix says 'nothing was tried' and does not say it for a read that failed", async () => {
    api(() => json(200, body({ remediations: [] })));
    await open();
    expect(sec("What was tried").getByText("Nothing was tried for this alert.")).toBeInTheDocument();
  });
  it("the agent's own conclusions are a table under 'hypotheses, not facts', and the whole text of a cause is readable", async () => {
    api();
    await open();
    const s = sec("What it concluded by itself");
    expect(s.getByText("hypotheses, not facts")).toBeInTheDocument();
    const t = s.getByRole("table");
    const r = within(t).getByRole("row", { name: /#431/ });
    expect(within(r).getByRole("link", { name: "#431" })).toHaveAttribute("href", "/incidents/431");
    expect(r).toHaveTextContent("checkout-gateway times out calling orders-api after 50ms");
    expect(r).toHaveTextContent("High");
    // the second line is not lost: it is behind a control
    expect(within(r).getByText("second line that is not shown")).toBeInTheDocument();
    expect(within(r).getByText("Show the rest")).toBeInTheDocument();
    const none = within(t).getByRole("row", { name: /#398/ });
    expect(none).toHaveTextContent("none recorded");
    // a confidence the agent did not give is "not rated", as the incident's page says
    expect(none).toHaveTextContent("not rated");
  });
  it("a cause the model wrote is text, never markup", async () => {
    api(() => json(200, body({ rcas: [{ ...memoryKey.rcas[0]!, root_cause: "<img src=x onerror=alert(1)> <b>bold</b>" }] })));
    await open();
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
  });
});

describe("a section that holds the newest rows says so", () => {
  const rows = <T,>(r: T, n: number, f: (r: T, i: number) => T) => Array.from({ length: n }, (_, i) => f(r, i));
  it("under its head, when it holds 20 rows, in each of the three", async () => {
    api(() => json(200, body({
      learned: rows(memoryKey.learned[0]!, 20, (r, i) => ({ ...r, incident_id: 400 - i })),
      remediations: rows(memoryKey.remediations[0]!, 20, (r, i) => ({ ...r, incident_id: 300 - i })),
      rcas: rows(memoryKey.rcas[0]!, 20, (r, i) => ({ ...r, incident_id: 500 - i })),
    })));
    await open();
    for (const h of ["What a person confirmed", "What was tried", "What it concluded by itself"]) expect(sec(h).getByText(/the newest 20/)).toBeInTheDocument();
  });
  it("not when it holds fewer", async () => {
    api();
    await open();
    expect(screen.queryByText(/the newest 20/)).toBeNull();
  });
});

describe("what the model reads first", () => {
  it("shows the recall verbatim, in a preformatted block, with a copy button that copies it as it is", async () => {
    const written: string[] = [];
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async (t: string) => { written.push(t); } } });
    api();
    await open();
    const pres = document.querySelectorAll(".nj-aside pre");
    expect(pres[0]!.textContent).toBe(memoryKey.recall!.incidents);
    expect(pres[1]!.textContent).toBe(memoryKey.recall!.remediations);
    expect(pres[0]).toHaveAttribute("translate", "no");
    await userEvent.click(screen.getAllByRole("button", { name: "Copy" })[0]!);
    expect(written).toEqual([memoryKey.recall!.incidents]);
  });
  it("says that a live alert is also given earlier incidents of similar wording, which this page does not show; not when the recall was not read", async () => {
    api();
    await open();
    expect(screen.getByText("A live alert can also bring earlier incidents of other alerts whose recorded cause shares wording with it. This page is asked without the alert's text, so it does not show them.")).toBeInTheDocument();
    api(() => json(200, body({ recall: { incidents: "", remediations: "" } })));
    await open();
    expect(screen.getByText(/shares wording with it/)).toBeInTheDocument();
  });
  it("a recall that could not be read says so; it is not 'nothing'", async () => {
    api(() => json(200, body({ recall: null })));
    await open();
    expect(screen.getByText("The agent's memory could not be read.")).toBeInTheDocument();
    expect(screen.queryByText(/starts without a memory/)).toBeNull();
    expect(screen.queryByText(/shares wording with it/)).toBeNull();
  });
  it("a recall of empty texts says the model starts without a memory of the alert", async () => {
    api(() => json(200, body({ recall: { incidents: "  \n", remediations: "" } })));
    await open();
    expect(screen.getByText("Nothing: the model starts without a memory of this alert.")).toBeInTheDocument();
    expect(document.querySelector(".nj-aside pre")).toBeNull();
  });
  it("one empty half is said to be empty beside the other", async () => {
    api(() => json(200, body({ recall: { incidents: "Previously CONFIRMED", remediations: "" } })));
    await open();
    expect(document.querySelectorAll(".nj-aside pre")).toHaveLength(1);
    expect(screen.getByText("Nothing about earlier fixes.")).toBeInTheDocument();
  });
  it("a key without a namespace says that the recall reads any namespace", async () => {
    api(() => json(200, body({ namespace: null })));
    await open("/memory/alert?name=HighErrorRate");
    expect(screen.getByText(/reads incidents of any namespace/)).toBeInTheDocument();
  });
  it("a key with a namespace does not say it", async () => {
    api();
    await open();
    expect(screen.queryByText(/any namespace/)).toBeNull();
  });
});

describe("the pane", () => {
  it("says how often, and when first and last, as far as the rows go", async () => {
    api();
    await open();
    expect(pane().getByText("Investigated").nextSibling).toHaveTextContent("4 times");
    expect(pane().getByText("First seen").nextSibling).toHaveTextContent(fmtWhen("2026-12-11T09:00:00Z", new Date(NOW)));
    expect(pane().getByText("Last seen").nextSibling).toHaveTextContent(fmtWhen("2026-12-22T06:00:00Z", new Date(NOW)));
    expect(pane().getByText("Namespace").nextSibling).toHaveTextContent("shop");
  });
  it("a key never investigated has no first or last seen", async () => {
    api(() => json(200, body({ rcas: [] })));
    await open();
    expect(pane().getByText("First seen").nextSibling).toHaveTextContent("not known");
  });
});

describe("the address and the read", () => {
  it("asks with the name and the namespace, and without ns for the key with none", async () => {
    const seen: string[] = [];
    api((q) => { seen.push(q.toString()); return json(200, memoryKey); });
    await open("/memory/alert?name=Foo%20Bar&ns=a%2Fb");
    expect(seen).toEqual(["name=Foo+Bar&ns=a%2Fb"]);
  });
  it("a name over 200 bytes is not a key", async () => {
    const seen = api();
    renderApp(`/memory/alert?name=${"é".repeat(101)}`);
    expect(await screen.findByText("There is no alert to show at this address.")).toBeInTheDocument();
    expect(seen.filter((x) => x.path.startsWith("/memory"))).toEqual([]);
  });
  it("an address with no name, or an empty namespace, is not a key and asks nothing", async () => {
    const seen = api();
    renderApp("/memory/alert?ns=shop");
    expect(await screen.findByText("There is no alert to show at this address.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/memory"))).toEqual([]);
  });
  it("a failed read says so and offers to try again", async () => {
    api(() => apiError(503, "unavailable", "the store is down"));
    renderApp(URL_OF);
    expect(await screen.findByText("The alert's memory could not be read")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
  it("another key shows nothing of the one before", async () => {
    api((q) => json(200, q.get("name") === "Watchdog" ? memoryKeyEmpty : memoryKey));
    const router = renderApp(URL_OF);
    await screen.findByText(/investigated 4 times/);
    await router.navigate("/memory/alert?name=Watchdog");
    await waitFor(() => expect(h1()).toHaveTextContent("Watchdog"));
    expect(screen.queryByText(/orders-api returned response version 2/)).toBeNull();
    await userEvent.click(screen.getAllByRole("link", { name: "Alert memory" })[0]!).catch(() => undefined);
  });
  it("a reader gets the page that says so, and no request is sent", async () => {
    const seen = api(() => json(200, memoryKey), "read_only");
    renderApp(URL_OF);
    expect(await screen.findByText("Only developers and admins can open Alert memory.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/memory"))).toEqual([]);
  });
});
