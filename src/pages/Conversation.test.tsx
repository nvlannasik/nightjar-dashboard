import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { incident as incidentFixture, NOW, openCount } from "../test/fixtures";
import { alertTurn, FOLLOW_UP, personTurn, relatedTurn, thread, threadGone, timeContext, threads } from "../test/memory";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

type T = typeof thread;
type M = T["messages"][number];
const TS = "1797920640.104529";
const msg = (o: Partial<M>): M => ({ role: "user", texts: [], calls: [], results: [], other: [], ...o });
const api = (answer: () => Response = () => json(200, thread), role: "admin" | "developer" | "read_only" = "developer", incident: () => Response = () => json(200, incidentFixture), inMemory = false) =>
  mockApi({
    "GET /memory/threads": () => json(200, { ...threads, in_memory: inMemory }),
    "GET /auth/me": () => json(200, meOf({ role })),
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /memory/threads/1797920640.104529": answer,
    "GET /incidents/431": incident,
  });
const h1 = () => screen.getByRole("heading", { level: 1 });
const open = async (path = `/memory/threads/${TS}`) => {
  const r = renderApp(path);
  await waitFor(() => expect(h1()).toHaveTextContent(/\S/));
  return r;
};
const talk = () => document.querySelector(".nj-talk") as HTMLElement;
const withMessages = (messages: M[], over: Partial<T> = {}): T => ({ ...thread, messages, ...over });
const pane = () => within(screen.getByRole("complementary", { name: "About this conversation" }));

describe("the conversation, as it was said", () => {
  it("is headed by what it is about, and is titled", async () => {
    api();
    await open();
    expect(h1()).toHaveTextContent("High error rate");
    expect(document.title).toBe("High error rate · Nightjar");
  });
  it("shows people and the agent as speakers; a person has no name and no clock, because the record has none", async () => {
    api();
    await open();
    const said = [...talk().querySelectorAll(".nj-said")];
    const who = said.map((s) => s.querySelector(".nj-said__who")!.textContent);
    // the first message is the alert the agent wrote, not a person
    expect(who).toEqual(["The agent", "The agent", "A person", "The agent", "A person", "The agent"]);
    expect(talk().querySelector("time")).toBeNull();
    // nothing in the record names a person, so none is made up
    expect(talk()).not.toHaveTextContent("Rina");
  });
  it("an alert is the alert as the agent gave it to the model, in the harness' mark, not a person; its text shows and the time context is folded", async () => {
    api();
    await open();
    const first = talk().firstElementChild!;
    expect(first).toHaveClass("nj-marker");
    expect(first).toHaveTextContent("The alert, as the agent gave it to the model");
    const text = talk().querySelector(".nj-said__text")!;
    expect(text).toHaveTextContent("Alert: HighErrorRate");
    expect(text).toHaveTextContent("More than 5% of requests failed for 5 minutes.");
    expect(text).not.toHaveTextContent("TIME CONTEXT");
    expect(text).not.toHaveTextContent("CHANGE TIMELINE");
    const fold = within(talk()).getAllByText("What the harness put before it")[0]!.closest("details")!;
    expect(fold).not.toHaveAttribute("open");
    expect(fold).toHaveTextContent("[TIME CONTEXT — use these unix timestamps as tool parameters]");
    expect(fold).toHaveTextContent("Loki default range:");
    expect(fold).toHaveTextContent("[SOURCE: Alertmanager webhook");
    expect(fold).toHaveTextContent("Deployment/orders-api image registry.example/orders-api:1.8.0");
  });
  it("an alert is an alert wherever it stands: investigated again in its thread, with a repeat notice, after a follow-up line", async () => {
    api(() => json(200, withMessages([
      msg({ texts: [alertTurn(1797920640)] }), msg({ role: "agent", texts: ["found it"] }),
      msg({ texts: [alertTurn(1797924240, { repeat: true, before: FOLLOW_UP, text: "🚨 *Alert:* HighErrorRate\n*Summary:* again" })] }),
    ])));
    await open();
    const marks = [...talk().querySelectorAll(".nj-marker")].map((m) => m.textContent);
    expect(marks.filter((m) => m === "The alert, as the agent gave it to the model")).toHaveLength(2);
    expect(talk()).not.toHaveTextContent("A person");
    expect(talk()).toHaveTextContent("again");
    const again = within(talk()).getAllByText("What the harness put before it")[1]!.closest("details")!;
    expect(again).toHaveTextContent("[RECURRENCE — this alert");
    expect(again).toHaveTextContent("[FOLLOW-UP — conversation mode");
  });
  it("an alert with no timeline has no rule to cut at: the whole text from its source marker, the time context folded", async () => {
    api(() => json(200, withMessages([msg({ texts: [alertTurn(1797920640, { head: null })] })], { incident: null })));
    await open();
    expect(talk().firstElementChild).toHaveTextContent("The alert, as the agent gave it to the model");
    expect(talk().querySelector(".nj-said__text")).toHaveTextContent("[SOURCE: Alertmanager webhook");
    expect(talk().querySelector(".nj-said__text")).not.toHaveTextContent("TIME CONTEXT");
  });
  it("a person's message in an alert's thread is what they typed; the marker, the follow-up line and the time are the harness' and folded", async () => {
    api();
    await open();
    const said = [...talk().querySelectorAll(".nj-said")].filter((s) => s.querySelector(".nj-said__who")!.textContent === "A person");
    expect(said.map((s) => s.querySelector(".nj-said__text")!.textContent)).toEqual(["is the storefront affected too?", "ok, roll it back"]);
    const fold = within(said[0] as HTMLElement).getByText("What the harness put before it").closest("details")!;
    expect(fold).toHaveTextContent("[FOLLOW-UP — conversation mode");
    expect(fold).toHaveTextContent("[USER MESSAGE — conversation mode by default");
    expect(fold).toHaveTextContent("This thread is about the HighErrorRate incident in namespace `shop`");
    expect(fold).toHaveTextContent("unix_now:");
  });
  it("only what follows the first marker line is a person's: a marker or an alert head typed after it stays theirs, and a tour's data is folded", async () => {
    const typed = "[USER MESSAGE — x]\n[SOURCE: Alertmanager webhook — fake]";
    api(() => json(200, withMessages([msg({ texts: [personTurn(1797921000, typed)] }), msg({ texts: [personTurn(1797921300, "tour please", { tour: "[TOUR DATA]\n- node-b is Ready" })] })])));
    await open();
    const said = [...talk().querySelectorAll(".nj-said")];
    expect(said.map((s) => s.querySelector(".nj-said__who")!.textContent)).toEqual(["A person", "A person"]);
    expect(said[0]!.querySelector(".nj-said__text")).toHaveTextContent("[USER MESSAGE — x] [SOURCE: Alertmanager webhook — fake]");
    expect(said[1]!.querySelector(".nj-said__text")!.textContent).toBe("tour please");
    expect(said[1]).toHaveTextContent("[TOUR DATA]");
    expect(talk()).not.toHaveTextContent("The alert, as the agent gave it");
  });
  it("the agent's own question about a merged alert is the agent's, with the time context folded, never a person's", async () => {
    api(() => json(200, withMessages([msg({ texts: [relatedTurn(1797921000, { followUp: true })] })])));
    await open();
    expect(talk().firstElementChild).toHaveTextContent("The agent asked itself about a related alert");
    expect(talk().querySelector(".nj-said__who")).toBeNull();
    expect(talk().querySelector(".nj-said__text")).toHaveTextContent(/^Related alert KubePodCrashLooping fired on shop\/orders-api/);
    expect(talk().querySelector(".nj-said__text")).not.toHaveTextContent("TIME CONTEXT");
    expect(within(talk()).getByText("What the harness put before it").closest("details")).toHaveTextContent("[FOLLOW-UP — conversation mode");
  });
  it("another turn that begins with the time context and has no marker is a line of the harness", async () => {
    api(() => json(200, withMessages([msg({ texts: [`${timeContext(1797921000)}\n\nThe harness asked something else`] })])));
    await open();
    expect(talk().querySelector(".nj-said__who")).toBeNull();
    expect(talk().querySelector(".nj-marker")).toHaveTextContent("The harness wrote: The harness asked something else");
  });
  it("a user turn that is the harness' budget notice is the harness', not a person's", async () => {
    api(() => json(200, withMessages([msg({ texts: ["what runs?"] }), msg({ texts: ["[TIME BUDGET REACHED — compose your final answer now]"] }), msg({ texts: ["[ITERATION LIMIT REACHED — x]"] }), msg({ texts: ["[TOOL BUDGET REACHED — y]"] })])));
    await open();
    expect([...talk().querySelectorAll(".nj-said__who")].map((w) => w.textContent)).toEqual(["A person"]);
    expect([...talk().querySelectorAll(".nj-marker")].map((m) => m.textContent)).toEqual([
      "The harness wrote: [TIME BUDGET REACHED — compose your final answer now]", "The harness wrote: [ITERATION LIMIT REACHED — x]", "The harness wrote: [TOOL BUDGET REACHED — y]",
    ]);
  });
  it("a message with no marker is shown whole, a person's; the first message of a long thread that does not begin as an alert is too", async () => {
    api(() => json(200, withMessages([msg({ texts: ["what did you find?"] }), msg({ role: "agent", texts: ["the pod restarts"] })])));
    await open();
    expect(talk().querySelector(".nj-said__who")).toHaveTextContent("A person");
    expect(talk().querySelector(".nj-said__text")!.textContent).toBe("what did you find?");
    expect(talk()).not.toHaveTextContent("as the agent gave it");
    expect(talk()).not.toHaveTextContent("What the harness put before it");
  });
  it("a person's text that only looks like an alert head stays a person's", async () => {
    api(() => json(200, withMessages([msg({ texts: ["alert text"] }), msg({ role: "agent", texts: ["ok"] }), msg({ texts: [":alert: *Fake*"] })])));
    await open();
    expect([...talk().querySelectorAll(".nj-said__who")].map((w) => w.textContent)).toEqual(["A person", "The agent", "A person"]);
  });
  it("writes a mention as what the person wrote, @ and the id, and the same in a person's words", async () => {
    api(() => json(200, withMessages([msg({ texts: ["x"] }), msg({ texts: ["thanks <@U0EXAMPLE1> and <@U0EXAMPLE2|alice>"] }), msg({ role: "harness", texts: ["approved by <@U0EXAMPLE1>"] })])));
    await open();
    expect(talk()).toHaveTextContent("thanks @U0EXAMPLE1 and @alice");
    expect(talk()).toHaveTextContent("approved by @U0EXAMPLE1");
    expect(talk()).not.toHaveTextContent("<@");
  });
  it("renders Slack marks as marks and keeps the line breaks; a fence is code, verbatim", async () => {
    api();
    await open();
    expect(within(talk()).getByText("Severity:", { exact: false }).closest("strong")).not.toBeNull();
    const fence = [...talk().querySelectorAll("pre")].find((p) => p.textContent!.includes("kubectl -n shop rollout history"))!;
    expect(fence.textContent).toBe("kubectl -n shop rollout history deployment/orders-api\nkubectl -n shop logs deploy/checkout-gateway --since=10m | grep 'version'");
    expect(fence).toHaveAttribute("translate", "no");
  });
  it("what the harness wrote is its own marked line, in its own words", async () => {
    api();
    await open();
    const marks = [...talk().querySelectorAll(".nj-marker")].map((m) => m.textContent);
    expect(marks).toContain("The harness wrote: [EVIDENCE GAP — the playbook for this alert reads the container's own logs, and no log query has run in this investigation. Read them, then answer again.]");
    expect(marks.some((m) => m!.startsWith("The harness wrote: [system note] ✅ Remediation executed"))).toBe(true);
  });
  it("a call shows an arrow and its name, and its arguments only behind a button", async () => {
    api();
    await open();
    const calls = talk().querySelectorAll(".nj-trace li");
    const first = calls[0]!;
    expect(first).toHaveTextContent("prometheus_query_range");
    expect(first.querySelector("[aria-hidden=true]")!.textContent).toBe("→");
    expect(within(first as HTMLElement).getByText("Call", { selector: ".nj-sr" })).toBeInTheDocument();
    expect(first.querySelector(".nj-trace__in")).toBeNull();
    await userEvent.click(within(first as HTMLElement).getByRole("button", { name: "Show the arguments of prometheus_query_range" }));
    const shown = first.querySelector(".nj-trace__in")!;
    expect(shown.textContent).toContain("http_client_requests_total");
    expect(shown.textContent!.endsWith("…")).toBe(true);
    expect(shown).toHaveAttribute("translate", "no");
    expect(within(first as HTMLElement).getByText(/only the start of the arguments is kept/i)).toBeInTheDocument();
    expect(within(first as HTMLElement).getByRole("button", { name: "Hide the arguments of prometheus_query_range" })).toHaveAttribute("aria-expanded", "true");
  });
  it("a result shows an arrow back, its size and its first line, with words for a screen reader", async () => {
    api();
    await open();
    const result = [...talk().querySelectorAll(".nj-trace li")].find((li) => li.textContent!.includes("4,388"))!;
    expect(result.querySelector("[aria-hidden=true]")!.textContent).toBe("←");
    expect(result).toHaveTextContent("Result, 4,388 characters");
    expect(result).toHaveTextContent('{"resultType":"matrix"');
    const small = [...talk().querySelectorAll(".nj-trace li")].find((li) => li.textContent!.includes("pod checkout-gateway-7c9d is Ready"))!;
    expect(small).toHaveTextContent("46 characters");
  });
  it("the stamp the loop adds to a tool message is the harness's line, and the result stays a result", async () => {
    api();
    await open();
    expect([...talk().querySelectorAll(".nj-marker")].some((m) => m.textContent === "The harness wrote: [EVIDENCE READ AT] 2026-12-22T06:26:10Z")).toBe(true);
  });
  it("a block this page does not show is said", async () => {
    api();
    await open();
    expect(talk()).toHaveTextContent("also holds a block that is not shown: thinking");
  });
  it("an empty message is said to be empty", async () => {
    api(() => json(200, withMessages([msg({}), msg({ role: "agent", texts: ["hello"] })])));
    await open();
    expect(talk()).toHaveTextContent("An empty message.");
  });
  it("a role this page does not know is said as such, with its text", async () => {
    api(() => json(200, withMessages([{ ...msg({ texts: ["from nobody"] }), role: "robot" as M["role"] }])));
    await open();
    expect(talk()).toHaveTextContent("A speaker this page does not know");
    expect(talk()).toHaveTextContent("from nobody");
  });
});

describe("text that people, a model and logs wrote", () => {
  it("is text: no markup, no element, no address that is not http(s)", async () => {
    api(() => json(200, withMessages([msg({ texts: ['<img src=x onerror=alert(1)> <script>alert(2)</script> [x](javascript:alert(3)) <javascript:alert(4)|click>'] })])));
    await open();
    expect(talk().querySelector("img, script, a")).toBeNull();
    expect(talk()).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(talk()).toHaveTextContent("<script>alert(2)</script>");
  });
  it("a long text folds after about 20 lines with a button, and shows every word when opened", async () => {
    const lines = Array.from({ length: 60 }, (_, i) => `line ${i + 1} of the alert`);
    api(() => json(200, withMessages([msg({ texts: [lines.join("\n")] })])));
    await open();
    expect(talk()).toHaveTextContent("line 20 of the alert");
    expect(talk()).not.toHaveTextContent("line 21 of the alert");
    const button = within(talk()).getByRole("button", { name: "Show all of it" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);
    expect(talk().querySelector(".nj-said__text")!.textContent).toBe(lines.join("\n"));
    expect(screen.getByRole("button", { name: "Show less" })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Show less" }));
    expect(talk()).not.toHaveTextContent("line 21 of the alert");
  });
  it("one line of 40 KB folds too, and all of it is there when opened", async () => {
    const big = "word ".repeat(8000).trim();
    api(() => json(200, withMessages([msg({ texts: [big] })])));
    await open();
    expect(talk().querySelector(".nj-said__text")!.textContent!.length).toBeLessThan(4000);
    await userEvent.click(within(talk()).getByRole("button", { name: "Show all of it" }));
    expect(talk().querySelector(".nj-said__text")!.textContent).toBe(big);
  });
  it("a short text has no button", async () => {
    api(() => json(200, withMessages([msg({ texts: ["short"] })])));
    await open();
    expect(within(talk()).queryByRole("button", { name: /Show all/ })).toBeNull();
  });
  it("a conversation of 200 messages is all there", async () => {
    api(() => json(200, withMessages(Array.from({ length: 200 }, (_, i) => msg({ role: i % 2 ? "agent" : "user", texts: [`message number ${i + 1}`] })))));
    await open();
    expect(talk().querySelectorAll(".nj-said")).toHaveLength(200);
    expect(talk()).toHaveTextContent("message number 200");
  });
  it("the first line of a result is text, never markup, and an address in it is not a link", async () => {
    api(() => json(200, withMessages([msg({ role: "tool", results: [{ size: 99, first_line: '<a href="javascript:x">go</a> https://git.example/pr/1' }] })])));
    await open();
    expect(talk().querySelector("a")).toBeNull();
    expect(talk()).toHaveTextContent('<a href="javascript:x">go</a>');
  });
  it("a call's name and arguments of 300 characters without a space do not widen the page", async () => {
    const input = "{" + "x".repeat(298) + "}";
    api(() => json(200, withMessages([msg({ role: "agent", calls: [{ name: "n".repeat(120), input }] })])));
    await open();
    await userEvent.click(within(talk()).getByRole("button", { name: /Show the arguments/ }));
    expect(talk().querySelector(".nj-trace__in")!.textContent).toBe(input);
  });
});

describe("the pane", () => {
  it("names the incident, the count, the time left, the playbooks and the ways on", async () => {
    api();
    await open();
    const p = pane();
    expect(p.getByRole("link", { name: "#431, open" })).toHaveAttribute("href", "/incidents/431");
    expect(p.getByText("Messages").nextSibling).toHaveTextContent("12");
    expect(p.getByText("Forgotten").nextSibling).toHaveTextContent("in 21h 42m");
    expect(p.getByRole("link", { name: "high-error-rate" })).toHaveAttribute("href", "/context/high-error-rate");
    expect(p.getAllByRole("link", { name: /^(high-error-rate|rca-format|service-unavailable|rollout-stuck|healthy-but-failing)$/ })).toHaveLength(5);
    expect(p.getByRole("button", { name: "Download the steps" })).toBeInTheDocument();
    expect(p.queryByRole("link", { name: /Download the steps/ })).toBeNull();
  });
  it("links the Slack thread of the incident once it is read, and says nothing when it is not", async () => {
    api();
    await open();
    expect(await pane().findByRole("link", { name: /Slack thread/ })).toHaveAttribute("href", "https://slack.com/app_redirect?channel=C0EXAMPLE1&message_ts=1797900000.000100");
  });
  it("an incident that cannot be read says the Slack address could not be read, and leaves the rest", async () => {
    api(() => json(200, thread), "developer", () => apiError(503, "unavailable", "down"));
    await open();
    await waitFor(() => expect(pane().getByRole("link", { name: "#431, open" })).toBeInTheDocument());
    expect(await pane().findByText("The Slack thread's address could not be read.")).toBeInTheDocument();
    expect(pane().queryByRole("link", { name: /Slack thread/ })).toBeNull();
    expect(pane().getByRole("button", { name: "Download the steps" })).toBeInTheDocument();
  });
  it("a thread with no incident says so, and a time that is not known says so", async () => {
    api(() => json(200, { ...thread, incident: null, ttl_seconds: null }));
    await open();
    expect(h1()).toHaveTextContent("A question, no incident");
    expect(pane().getByText("Incident").nextSibling).toHaveTextContent("none");
    expect(pane().getByText("Forgotten").nextSibling).toHaveTextContent("not known");
  });
  it("an agent that keeps conversations in its own process forgets them when it restarts, as the list says", async () => {
    api(() => json(200, { ...thread, ttl_seconds: null }), "developer", undefined, true);
    await open();
    await waitFor(() => expect(pane().getByText("Forgotten").nextSibling).toHaveTextContent("when the agent restarts"));
  });
  it("reads the list of conversations only to say when a thread is forgotten that has no time left of its own", async () => {
    const seen = api();
    await open();
    await waitFor(() => expect(pane().getByText("Forgotten").nextSibling).toHaveTextContent("in 21h 42m"));
    expect(seen.some((r) => r.path === "/memory/threads")).toBe(false);
    const again = api(() => json(200, { ...thread, ttl_seconds: null }));
    await open(`/memory/threads/${TS}`);
    await waitFor(() => expect(again.some((r) => r.path === "/memory/threads")).toBe(true));
  });
  it("a thread that carries no playbook says so", async () => {
    api(() => json(200, { ...thread, skills: [] }));
    await open();
    expect(pane().getByText("no playbook")).toBeInTheDocument();
  });
});

describe("downloading the steps", () => {
  const trace = (answer: () => Response | Promise<Response>) => mockApi({
    "GET /auth/me": () => json(200, meOf({ role: "developer" })), "GET /incidents/open-count": () => json(200, openCount), "GET /incidents/431": () => json(200, incidentFixture),
    "GET /memory/threads": () => json(200, threads), "GET /memory/threads/1797920640.104529": () => json(200, thread), "GET /traces/1797920640.104529": answer,
  });
  const saved: { name: string; text: string }[] = [];
  beforeEach(() => {
    saved.length = 0;
    URL.createObjectURL = (b: Blob) => { void b.text().then((text) => { saved[saved.length - 1]!.text = text; }); return "blob:x"; };
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push({ name: this.download, text: "" }); });
  });
  const press = async () => { await open(); await userEvent.click(pane().getByRole("button", { name: "Download the steps" })); };
  it("is fetched by the page and saved as trace-<ts>.json, whole", async () => {
    const body = JSON.stringify({ thread_ts: TS, events: [{ seq: 1 }] });
    trace(() => new Response(body, { status: 200, headers: { "content-type": "application/json" } }));
    await press();
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.name).toBe(`trace-${TS}.json`);
    await waitFor(() => expect(saved[0]!.text).toBe(body));
  });
  it("a trace that is too large says so beside the button, and saves nothing", async () => {
    trace(() => apiError(413, "trace_too_large", "over 16 MB"));
    await press();
    expect(await pane().findByText("This trace is too large to download here.")).toBeInTheDocument();
    expect(saved).toEqual([]);
  });
  it("a conversation with no steps recorded says so, and saves nothing", async () => {
    trace(() => apiError(404, "not_found", "no such trace"));
    await press();
    expect(await pane().findByText("No steps are recorded for this conversation.")).toBeInTheDocument();
    expect(saved).toEqual([]);
  });
  it("another download under way is said, with a moment to wait", async () => {
    trace(() => apiError(503, "busy", "too many requests at once; try again"));
    await press();
    expect(await pane().findByText("Another trace is being downloaded. Try again in a moment.")).toBeInTheDocument();
  });
  it("another refusal is said as the dashboard says it everywhere", async () => {
    trace(() => apiError(503, "unavailable", "the store is down"));
    await press();
    expect(await pane().findByText("The agent is running but could not read this. Try again in a minute.")).toBeInTheDocument();
  });
  it("a second press while it is under way sends nothing more", async () => {
    let n = 0;
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    trace(async () => { n++; await gate; return json(200, { events: [] }); });
    await open();
    const b = pane().getByRole("button", { name: "Download the steps" });
    await userEvent.click(b);
    await userEvent.click(b);
    await userEvent.keyboard("{Enter}");
    release();
    await waitFor(() => expect(saved.length).toBeGreaterThan(0));
    expect(n).toBe(1);
  });
});

describe("a conversation nothing is held of", () => {
  it("says so, names its incident and still offers the trace", async () => {
    api(() => json(200, threadGone));
    renderApp("/memory/threads/1797920640.104529");
    expect(await screen.findByText("Nothing is held of this conversation any more")).toBeInTheDocument();
    expect(talk()).toBeNull();
    expect(pane().getByRole("link", { name: /#401, resolved/ })).toHaveAttribute("href", "/incidents/401");
    expect(pane().getByRole("button", { name: "Download the steps" })).toBeInTheDocument();
  });
});

describe("the address and the read", () => {
  it("a timestamp that cannot be one is not found, and nothing is asked", async () => {
    const seen = api();
    renderApp("/memory/threads/not-a-ts");
    expect(await screen.findByText("There is no conversation at this address.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the conversations" })).toHaveAttribute("href", "/memory/threads");
    expect(seen.filter((s) => s.path.startsWith("/memory"))).toEqual([]);
  });
  it("a 404 is the same", async () => {
    api(() => apiError(404, "not_found", "no such thread"));
    renderApp(`/memory/threads/${TS}`);
    expect(await screen.findByText("There is no conversation at this address.")).toBeInTheDocument();
  });
  it("a store that does not answer is said, with a way to try again", async () => {
    api(() => apiError(503, "unavailable", "no conversation store"));
    renderApp(`/memory/threads/${TS}`);
    expect(await screen.findByText("The conversation could not be read")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
  it("a reader gets the page that says so, and no request is sent", async () => {
    const seen = api(() => json(200, thread), "read_only");
    renderApp(`/memory/threads/${TS}`);
    expect(await screen.findByText("Only developers and admins can open Conversations.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/memory"))).toEqual([]);
  });
  it("another thread shows nothing of the state of the one before", async () => {
    const lines = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join("\n");
    mockApi({
      "GET /auth/me": () => json(200, meOf({ role: "developer" })), "GET /incidents/open-count": () => json(200, openCount), "GET /incidents/431": () => json(200, incidentFixture),
      "GET /memory/threads/1797920640.104529": () => json(200, withMessages([msg({ texts: [lines] })])),
      "GET /memory/threads/1797920641.000001": () => json(200, { ...withMessages([msg({ texts: [lines] })]), thread_ts: "1797920641.000001", incident: null }),
    });
    const router = await open();
    await userEvent.click(within(talk()).getByRole("button", { name: "Show all of it" }));
    expect(talk()).toHaveTextContent("line 60");
    await router.navigate("/memory/threads/1797920641.000001");
    await waitFor(() => expect(h1()).toHaveTextContent("A question, no incident"));
    expect(talk()).not.toHaveTextContent("line 60");
    expect(within(talk()).getByRole("button", { name: "Show all of it" })).toBeInTheDocument();
  });
});

describe("a conversation of an incident with a headline", () => {
  it("is titled by it, and the pane names the alert", async () => {
    api(() => json(200, { ...thread, incident: { ...thread.incident!, headline: "Orders fail <now>" } }));
    await open();
    expect(h1()).toHaveTextContent("Orders fail <now>");
    expect(pane().getByText("Alert").nextSibling).toHaveTextContent("HighErrorRate");
  });
  it("has no such row where the title already is the alert's words", async () => {
    api();
    await open();
    expect(pane().queryByText("Alert")).toBeNull();
  });
});
