import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOW, openCount } from "../test/fixtures";
import { agentContext } from "../test/agent";
import { harness, harnessNone, harnessOdd, harnessQuiet } from "../test/gates";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const api = (answer: () => Response = () => json(200, harness), role: "admin" | "developer" | "read_only" = "developer", context: () => Response = () => json(200, agentContext)) =>
  mockApi({ "GET /auth/me": () => json(200, meOf({ role })), "GET /incidents/open-count": () => json(200, openCount), "GET /harness": answer, "GET /agent/context": context });
const h1 = () => screen.getByRole("heading", { level: 1 });
const open = async () => {
  renderApp("/harness");
  await waitFor(() => expect(h1()).toHaveTextContent(/\S/));
};
const rows = () => [...document.querySelectorAll<HTMLElement>("tbody tr")];
const cells = (tr: HTMLElement) => [...tr.children].map((c) => c.textContent);

describe("what is read", () => {
  it("reads the agent's context once per visit, for the backends' names, while the harness' own numbers are read again", async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"], shouldAdvanceTime: true });
    vi.setSystemTime(new Date(NOW));
    const seen = api();
    await open();
    await waitFor(() => expect(seen.filter((r) => r.path === "/agent/context")).toHaveLength(1));
    await act(async () => { await vi.advanceTimersByTimeAsync(190_000); });
    expect(seen.filter((r) => r.path === "/harness").length).toBeGreaterThan(1);
    expect(seen.filter((r) => r.path === "/agent/context")).toHaveLength(1);
  });
});

describe("the sentence", () => {
  it("names the two checks with the most to say this week, and is titled", async () => {
    api();
    await open();
    expect(h1()).toHaveTextContent("The same-call check answered 41 repeated calls from memory this week, and 9 answers were lowered from High to Medium");
    expect(document.title).toBe("Harness · Nightjar");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("The agent finished 31 investigations this week. The counts below also cover side investigations, conversations and fix proposals.");
  });
  it("a quiet week says that no check had to step in", async () => {
    api(() => json(200, harnessQuiet));
    await open();
    expect(h1()).toHaveTextContent(/^In 31 investigations this week no check had to step in$/);
  });
  it("no investigation says so, and when checks stepped in all the same it says where that was not", async () => {
    api(() => json(200, { ...harnessNone, gates: [{ name: "deadline", outcome: "forced", d7: 2, d30: 2 }] }));
    await open();
    expect(h1()).toHaveTextContent(/^No investigation is on record this week$/);
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("Checks stepped in 2 times this week all the same.");
  });
  it("nothing recorded in 30 days is not a table of zeros", async () => {
    api(() => json(200, harnessNone));
    await open();
    expect(screen.getByText("No check has recorded a decision in 30 days")).toBeInTheDocument();
    expect(document.querySelector("table")).toBeNull();
    expect(screen.getByText("No model call was timed this week.")).toBeInTheDocument();
  });
});

describe("the checks", () => {
  it("a row for each check: its name in words with its own name under it, what it does, this week, 30 days, and what became of it", async () => {
    api();
    await open();
    const [first, cap, gap] = rows();
    expect(cells(first!)).toEqual(["Same call twicerepeat-call", "Answers a repeated tool call from what it returned the first time, without running it again", "41", "173", "173 answered from memory"]);
    expect(first!.querySelector("th a")).toHaveAttribute("href", "/harness/repeat-call");
    expect(cells(cap!)[4]).toBe("38 capped, 44 left High as it was");
    expect(cells(cap!)[2]).toBe("9");
    expect(cells(gap!)[4]).toBe("21 used the new answer, 6 went back to the earlier answer, nothing new was read, 4 went back to the earlier answer, the new one was worse");
  });
  it("a nudge's fates are not counted as the check stepping in, and a look that changed nothing is not either", async () => {
    api();
    await open();
    const byName = (n: string) => rows().find((r) => r.querySelector("th small")?.textContent === n)!;
    expect(cells(byName("log-gap"))[2]).toBe("7");
    expect(cells(byName("log-gap"))[3]).toBe("31");
    expect(cells(byName("rca-structure"))[2]).toBe("0");
    expect(cells(byName("rca-structure"))[3]).toBe("0");
  });
  it("a check this page has no words for is shown by its own name, with its outcomes, and not dropped; so is an outcome it does not know", async () => {
    api(() => json(200, harnessOdd));
    await open();
    const odd = rows().find((r) => r.textContent!.includes("vetoed"))!;
    expect(odd.querySelector("th")).toHaveTextContent(`new-${"x".repeat(110)}`);
    expect(odd.querySelector("th a")).toHaveAttribute("translate", "no");
    expect(odd).toHaveTextContent("This page has no words for this check");
    expect(odd).toHaveTextContent("5 vetoed");
    expect(rows().find((r) => r.textContent!.includes("Same call twice"))).toHaveTextContent(`3 answered from memory, 1 odd-${"x".repeat(110)}`);
    expect(rows()).toHaveLength(3);
  });
  it("a check's link leads to its page, its name encoded", async () => {
    api(() => json(200, { ...harnessOdd, gates: [{ name: "a/b?c", outcome: "x", d7: 1, d30: 1 }] }));
    await open();
    expect(rows()[0]!.querySelector("th a")).toHaveAttribute("href", "/harness/a%2Fb%3Fc");
  });
});

describe("how long a model takes", () => {
  it("one line for each backend: its calls, the middle and the slowest 5% in words, on one scale", async () => {
    api();
    await open();
    const lines = [...document.querySelectorAll<HTMLElement>(".nj-lat__track")];
    expect(lines).toHaveLength(3);
    expect(lines[2]).toHaveAttribute("aria-label", "private-b: half under 21.4s, the slowest 5% over 1m 28s");
    expect(lines[2]!.querySelector<HTMLElement>(".nj-c2")!.style.width).toMatch(/^7\d\.\d%$/);
    const first = lines[0]!.closest(".nj-line")!;
    expect(first).toHaveTextContent("heavy-a41 calls");
    expect(first).toHaveTextContent("half under 3.9s, the slowest 5% over 9.0s");
  });
  it("a backend of the agent that has no timed call this week is said under the list, by name", async () => {
    api(() => json(200, harness), "developer", () => json(200, { ...agentContext, backends: [...agentContext.backends, { ...agentContext.backends[0]!, name: "private-llm-b" }] }));
    await open();
    expect(await screen.findByText("private-llm-b: no answer was timed this week")).toBeInTheDocument();
    expect(screen.queryByText(/heavy-a: no answer/)).toBeNull();
  });
  it("when the backends cannot be read the list says nothing of them", async () => {
    api(() => json(200, harness), "developer", () => apiError(503, "unavailable", "no skill registry"));
    await open();
    expect(await screen.findByText("heavy-a")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("no answer was timed");
  });
  it("no timed call is not an empty chart", async () => {
    api(() => json(200, harnessQuiet));
    await open();
    expect(screen.getByText("No model call was timed this week.")).toBeInTheDocument();
    expect(document.querySelector(".nj-lat__track")).toBeNull();
  });
});

describe("the read and the role", () => {
  it("a read that failed says so and offers a retry, with no figure", async () => {
    api(() => apiError(503, "unavailable", "the store did not answer"));
    renderApp("/harness");
    expect(await screen.findByText("The harness could not be read")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(document.querySelector("table")).toBeNull();
  });
  it("a reader gets the page that says so, and no request is sent", async () => {
    const seen = api(() => json(200, harness), "read_only");
    renderApp("/harness");
    expect(await screen.findByText("Only developers and admins can open Harness.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/harness"))).toEqual([]);
  });
  it("the rail has Harness, current on this page", async () => {
    api();
    await open();
    const link = within(screen.getByRole("navigation", { name: "Agent" })).getByRole("link", { name: "Harness" });
    expect(link).toHaveAttribute("aria-current", "page");
  });
});
