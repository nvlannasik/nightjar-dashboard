import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOW, openCount } from "../test/fixtures";
import { agentContext, agentContextLong, agentContextReal, agentContextUnread, agentPrompt, skillList } from "../test/agent";
import { outlineOf } from "../text/markdown";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const api = (answer: () => Response = () => json(200, agentContext), role: "admin" | "developer" | "read_only" = "developer") =>
  mockApi({
    "GET /auth/me": () => json(200, meOf({ role })),
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /agent/context": answer,
  });
const h1 = () => screen.getByRole("heading", { level: 1 });
const open = async () => {
  renderApp("/context");
  await waitFor(() => expect(h1()).toHaveTextContent(/\S/));
};
const windows = () => [...document.querySelectorAll<HTMLElement>(".nj-window")];
const parts = (w: HTMLElement) => [...w.querySelectorAll<HTMLElement>(".nj-meter i")].map((i) => [i.className, i.style.width]);

describe("the sentence", () => {
  it("says what the smallest window leaves for evidence, and is titled", async () => {
    api();
    await open();
    expect(h1()).toHaveTextContent("With private-b the agent has 5,404 tokens left for evidence");
    expect(document.title).toBe("Context · Nightjar");
  });
  it("a window with nothing left says so, and how far over it is", async () => {
    api(() => json(200, agentContextLong));
    await open();
    expect(h1()).toHaveTextContent("With private-b the agent has no room left for evidence: it is 1,200 tokens over");
    expect(h1()).not.toHaveTextContent("tokens left");
  });
  it("exactly none left is not 'over' and not 'left'", async () => {
    api(() => json(200, { ...agentContext, effective: { backend: "private-b", available: 0 } }));
    await open();
    expect(h1()).toHaveTextContent(/^With private-b the agent has no room left for evidence$/);
  });
  it("tools that could not be read: the headline says their share is not known, and no figure rests on it", async () => {
    api(() => json(200, agentContextUnread));
    await open();
    expect(h1()).toHaveTextContent("How much room the agent has left for evidence is not known");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("The tool list could not be read (the tool server did not answer: connection refused)");
    expect(document.body).not.toHaveTextContent("22,724");
    for (const w of windows()) {
      expect(w).toHaveTextContent("tools not known");
      expect(w).not.toHaveTextContent(/tools 0\b/);
      expect(w).toHaveTextContent("room left for evidence not known");
      // what is not known is not drawn as a hatched "free" part, nor is the tools' share
      expect(parts(w).map(([c]) => c)).toEqual(["nj-c1", "nj-c3"]);
    }
  });
});

describe("where the window goes", () => {
  it("one bar for each backend, each its own whole window: rules, tools, kept for the answer, then what is left", async () => {
    api();
    await open();
    expect(windows()).toHaveLength(3);
    expect(parts(windows()[2]!)).toEqual([["nj-c1", "19.9%"], ["nj-c2", "42.3%"], ["nj-c3", "24.6%"], ["nj-free", "13.2%"]]);
    expect(parts(windows()[0]!).map(([c]) => c)).toEqual(["nj-c1", "nj-c2", "nj-c3", "nj-free"]);
    expect(windows()[0]).toHaveTextContent("heavy-a large-1, 200,000 tokens");
    expect(windows()[0]).toHaveTextContent("164,444 left for evidence");
  });
  it("says the figures in words and the colours once", async () => {
    api();
    await open();
    expect(windows()[2]).toHaveTextContent("Rules 8,140, tools 17,320, kept for the answer 10,096.");
    const legend = screen.getByRole("list", { name: "What the colours are" });
    expect(within(legend).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Rules", "Tools", "Kept for the answer", "Left for evidence"]);
  });
  it("names the window that decides", async () => {
    api();
    await open();
    expect(windows().map((w) => w.textContent!.includes("the smallest window"))).toEqual([false, false, true]);
  });
  it("a backend over its window has no 'left' part, a bar that is full and the figure in red", async () => {
    api(() => json(200, agentContextLong));
    await open();
    const over = windows()[5]!;
    expect(over).toHaveTextContent("no room left for evidence: 2,788 over");
    expect(over.querySelector(".nj-bad")).not.toBeNull();
    const p = parts(over);
    expect(p.map(([c]) => c)).toEqual(["nj-c1", "nj-c2", "nj-c3"]);
    expect(p.reduce((s, [, w]) => s + parseFloat(w!), 0)).toBeCloseTo(100, 0);
  });
  it("six backends, with names of 120 characters, are six bars", async () => {
    api(() => json(200, agentContextLong));
    await open();
    expect(windows()).toHaveLength(6);
    expect(windows()[0]).toHaveTextContent(agentContextLong.backends[0]!.name);
  });
  it("one backend is not 'the smallest window'", async () => {
    api(() => json(200, agentContextReal));
    await open();
    expect(windows()[0]).not.toHaveTextContent("the smallest window");
  });
  it("one backend that names no model does not print the dash", async () => {
    api(() => json(200, agentContextReal));
    await open();
    expect(windows()).toHaveLength(1);
    expect(windows()[0]).toHaveTextContent(/^claude 200,000 tokens/);
    expect(windows()[0]).not.toHaveTextContent("—");
  });
  it("a window of nothing draws no bar and does not divide by it", async () => {
    api(() => json(200, { ...agentContext, backends: [{ name: "x", model: "m", window: 0, reserve: 0, core: 0, tools: 0, available: 0 }] }));
    await open();
    expect(parts(windows()[0]!)).toEqual([]);
  });
  it("no backend is said, not drawn as nothing", async () => {
    api(() => json(200, { ...agentContext, backends: [] }));
    await open();
    expect(screen.getByText("The agent has no backend to read a window from.")).toBeInTheDocument();
  });
});

describe("the figure above and the bar of the backend it names", () => {
  const withReserves = (r: number[]) => ({ ...agentContext, backends: agentContext.backends.map((b, i) => ({ ...b, reserve: r[i]! })) });
  it("when the backends keep different answers, the bar of that backend says what the figure keeps", async () => {
    api(() => json(200, withReserves([16384, 10096, 10096])));
    await open();
    expect(windows()[2]).toHaveTextContent("The figure above keeps 16,384 for the longest answer any backend may give; this bar keeps its own 10,096.");
    expect(windows()[0]).not.toHaveTextContent("The figure above");
    expect(windows()[1]).not.toHaveTextContent("The figure above");
  });
  it("when they keep the same, nothing is said", async () => {
    api();
    await open();
    expect(document.body).not.toHaveTextContent("The figure above");
  });
  it("when the named backend keeps the most itself, nothing is said", async () => {
    api(() => json(200, withReserves([10096, 10096, 16384])));
    await open();
    expect(document.body).not.toHaveTextContent("The figure above");
  });
  it("with the tools unread no figure is kept, so nothing is said", async () => {
    api(() => json(200, { ...agentContextUnread, backends: agentContextUnread.backends.map((b, i) => ({ ...b, reserve: i === 0 ? 16384 : b.reserve })) }));
    await open();
    expect(document.body).not.toHaveTextContent("The figure above");
  });
});

describe("the playbooks", () => {
  const rows = () => within(screen.getByRole("table", { name: "Playbooks" })).getAllByRole("row").slice(1);
  const cells = (r: HTMLElement) => [...r.querySelectorAll("th, td")].map((c) => c.textContent);
  it("are a table: name, what it adds, loaded for, characters", async () => {
    api();
    await open();
    expect(screen.getByText("6 playbooks, 8,000 characters at most")).toBeInTheDocument();
    expect(cells(rows()[0]!)).toEqual(["house-rules", "What holds in every investigation: one change at a time, evidence before advice", "always", "1,240"]);
    expect(within(rows()[1]!).getByRole("link", { name: "crashloopbackoff" })).toHaveAttribute("href", "/context/crashloopbackoff");
  });
  it("say words to choose between as words, and any other pattern as written", async () => {
    api();
    await open();
    expect(cells(rows()[1]!)[2]).toBe("crashloop, restarting, restart count");
    expect(cells(rows()[4]!)[2]).toBe("mode:(alert|investigation)");
    expect(rows()[4]!.querySelector("code")).toHaveAttribute("translate", "no");
    expect(cells(rows()[2]!)[2]).toBe(agentContext.skills[2]!.when);
  });
  it("a pattern of 600 characters is one line in the table and whole in the page", async () => {
    api(() => json(200, agentContextLong));
    await open();
    const long = agentContextLong.skills[5]!;
    expect(long.when.length).toBeGreaterThan(590);
    expect(rows()[5]!.querySelector<HTMLElement>(".nj-clip")!.textContent).toBe(long.when);
  });
  it("a name is encoded in the link", async () => {
    api(() => json(200, { ...agentContext, skills: [{ ...agentContext.skills[1]!, name: "a b/c?d" }] }));
    await open();
    expect(within(rows()[0]!).getByRole("link")).toHaveAttribute("href", "/context/a%20b%2Fc%3Fd");
  });
  it("a playbook loaded by a kind of run says it in words when the pattern is exactly that, else the pattern", async () => {
    const mk = (when: string) => ({ ...skillList[4]!, when });
    api(() => json(200, { ...agentContext, skills: [mk("mode:alert"), mk("mode:postmortem"), mk("mode:alert|x"), mk("mode:conversation")] }));
    await open();
    expect(cells(rows()[0]!)[2]).toBe("for every alert investigation");
    expect(cells(rows()[1]!)[2]).toBe("for a postmortem draft");
    expect(cells(rows()[2]!)[2]).toBe("mode:alert|x");
    expect(cells(rows()[3]!)[2]).toBe("mode:conversation");
  });
  it("21 playbooks are 21 rows", async () => {
    api(() => json(200, agentContextReal));
    await open();
    expect(rows()).toHaveLength(21);
    expect(screen.getByText("21 playbooks, 8,000 characters at most")).toBeInTheDocument();
  });
  it("none is said, not an empty table", async () => {
    api(() => json(200, { ...agentContext, skills: [] }));
    await open();
    expect(screen.getByText("The agent has no playbook loaded.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("the rules", () => {
  const section = () => within(screen.getByRole("heading", { level: 2, name: "The rules" }).closest("section")!);
  const parted = () => section().getAllByRole<HTMLAnchorElement>("link").filter((a) => a.hash);
  it("are said in lines and parts, each part a link to its heading, and Read the rules", async () => {
    api();
    await open();
    expect(section().getByText("412 lines in 7 parts")).toBeInTheDocument();
    expect(parted().map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Scope of Work", "/prompt#md-scope-of-work"], ["Evidence and Reasoning Rules", "/prompt#md-evidence-and-reasoning-rules"], ["Loki", "/prompt#md-loki"],
      ["Prometheus", "/prompt#md-prometheus"], ["Execution & Remediation", "/prompt#md-execution-remediation"], ["Safety Guidelines", "/prompt#md-safety-guidelines"], ["Output", "/prompt#md-output"],
    ]);
    expect(section().getByRole("link", { name: "Read the rules" })).toHaveAttribute("href", "/prompt");
  });
  it("a heading said twice has its second address", async () => {
    api(() => json(200, { ...agentContext, core: { ...agentContext.core, sections: ["Notes", "Loki", "Notes"] } }));
    await open();
    expect(parted().map((a) => a.getAttribute("href"))).toEqual(["/prompt#md-notes", "/prompt#md-loki", "/prompt#md-notes-2"]);
  });
  it("the address of a part is the slug of its heading in the text of the rules: no heading of another level in the drawn prompt shares one with a ## heading", async () => {
    api();
    await open();
    const ids = outlineOf(agentPrompt.body).filter((h) => h.level === 2).map((h) => `/prompt#${h.id}`);
    expect(parted().map((a) => a.getAttribute("href"))).toEqual(ids);
    // the pin: a ### heading takes its own slug, and none of the ## ones is renumbered by it
    const all = outlineOf(agentPrompt.body);
    expect(new Set(all.map((h) => h.id)).size).toBe(all.length);
    expect(all.some((h) => h.level === 3)).toBe(true);
  });
  it("a prompt with no part of its own is its lines only", async () => {
    api(() => json(200, agentContextReal));
    await open();
    expect(section().getByText("412 lines")).toBeInTheDocument();
    expect(parted()).toEqual([]);
  });
});

describe("the read and the role", () => {
  it("a read that failed says so and offers a retry, with no figure", async () => {
    api(() => apiError(503, "unavailable", "no skill registry"));
    renderApp("/context");
    expect(await screen.findByText("The context could not be read")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("tokens left");
  });
  it("a reader gets the page that says so, and no request is sent", async () => {
    const seen = api(() => json(200, agentContext), "read_only");
    renderApp("/context");
    expect(await screen.findByText("Only developers and admins can open Context.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/agent"))).toEqual([]);
  });
  it("the rail has Context, current on this page", async () => {
    api();
    await open();
    expect(within(screen.getByRole("navigation", { name: "Agent" })).getByRole("link", { name: "Context" })).toHaveAttribute("aria-current", "page");
  });
});
