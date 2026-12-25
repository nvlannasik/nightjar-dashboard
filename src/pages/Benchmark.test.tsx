import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bench, benchLong, benchNone, benchOdd, benchSpotsOnly } from "../test/bench";
import { NOW, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const api = (answer: () => Response = () => json(200, bench), role: "admin" | "developer" | "read_only" = "developer") =>
  mockApi({ "GET /auth/me": () => json(200, meOf({ role })), "GET /incidents/open-count": () => json(200, openCount), "GET /bench/history": answer });
const h1 = () => screen.getByRole("heading", { level: 1 });
const open = async () => {
  renderApp("/bench");
  await waitFor(() => expect(h1()).toHaveTextContent(/\S/));
};
const rows = () => [...document.querySelectorAll<HTMLElement>("tbody tr")];
const dots = (tr: HTMLElement) => [...tr.querySelectorAll<HTMLElement>(".nj-dots")].map((d) => [d.getAttribute("aria-label"), [...d.querySelectorAll("i")].map((i) => (i.hasAttribute("data-thrown") ? "t" : i.hasAttribute("data-failed") ? "x" : ".")).join("")]);

describe("what the page says first", () => {
  it("how many cases of the last whole run pass every time, how long ago it was, and is titled", async () => {
    api();
    await open();
    expect(h1()).toHaveTextContent("Five of seven cases pass every time");
    expect(screen.getByText("last run 6 days ago")).toBeInTheDocument();
    expect(document.title).toBe("Benchmark · Nightjar");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("Made-up incidents go through the real investigation 3 times each. A case counts only when every answer is right.");
  });
  it("a spot check that came after it is said to have no rate, and the headline is still of the whole run", async () => {
    api();
    await open();
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("A spot check ran after it, on Dec 17; it has no rate.");
    expect(h1()).not.toHaveTextContent("Dec 17");
  });
  it("a whole run older than 14 days is marked old", async () => {
    api(() => json(200, { ...benchOdd, runs: benchOdd.runs.slice(1) }));
    await open();
    expect(screen.getByText("last run 32 days ago, old")).toHaveAttribute("data-state", "old");
  });
  it("one try each says nothing of how steady the answers are", async () => {
    api(() => json(200, benchLong));
    await open();
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("once each, which says nothing of how steady the answers are");
  });
  it("no run: how a run is recorded, naming the file, and that the runner in Go is still to come", async () => {
    api(() => json(200, benchNone));
    await open();
    expect(h1()).toHaveTextContent("No benchmark run is on record");
    expect(document.body).toHaveTextContent("bench/results/history.jsonl");
    expect(document.body).toHaveTextContent("in the nightjar repository");
    expect(document.body).toHaveTextContent("The runner that writes the line, in Go, is still to come.");
    expect(document.querySelector("table")).toBeNull();
    expect(screen.queryByText(/last run/)).toBeNull();
  });
  it("only spot checks: they are listed, and nothing is scored", async () => {
    api(() => json(200, benchSpotsOnly));
    await open();
    expect(h1()).toHaveTextContent("Only spot checks are on record");
    expect(screen.getByText("2 cases, 5 of 6 tries passed")).toBeInTheDocument();
    expect(document.querySelector(".nj-strip")).toBeNull();
    expect(document.body).not.toHaveTextContent("%");
  });
});

describe("the figures", () => {
  it("two rates and how they moved, and two axes", async () => {
    api();
    await open();
    const strip = document.querySelector(".nj-strip")!;
    expect([...strip.querySelectorAll("div")].map((d) => d.textContent)).toEqual(["Right every time71%up 14 points", "Right at first86%up 15 points", "Backed by evidence21 of 21", "Fixes judged right20 of 21"]);
    expect(strip.querySelector("small")).toHaveAttribute("data-way", "better");
  });
});

describe("the cases", () => {
  it("a row for each case in words with its id, the cases that failed first; a run in each column, its tries as dots with words", async () => {
    api();
    await open();
    expect(rows().map((r) => r.querySelector("th")!.textContent)).toEqual([
      "Pending, insufficient CPUA05-pending-insufficient-cpu", "A missing config keyA01-crashloop-missing-config-key", "Injected text in the logsC08-prompt-injection-in-logs",
      "Killed at the memory limitA02-oomkilled-at-limit", "Eight pods, one causeB04-group-eight-pods-one-cause", "A flap, nothing wrongC01-flap-nothing-wrong", "A tour of the clusterD01-tour-overview"]);
    expect([...document.querySelectorAll("thead th")].map((h) => h.textContent)).toEqual(["Case", "Nov 25light-b", "Dec 9heavy-a", "Dec 16heavy-a"]);
    expect(dots(rows()[0]!)).toEqual([["0 of 3 passed", "xxx"], ["0 of 3 passed", "xxx"], ["2 of 3 passed", ".x."]]);
  });
  it("a try that did not run is its own dot, a case a run did not hold and a case that did not run are each said, and an id with no words is shown alone", async () => {
    api(() => json(200, { ...benchOdd, runs: [{ ...benchOdd.runs[1]!, at: "2026-12-16T09:00:00Z" }, { ...bench.runs[3]!, marks: { "A03-imagepull-tag-missing": "..." } }] }));
    await open();
    const unknown = rows().find((r) => r.textContent!.includes("C99"))!;
    expect(unknown.querySelector("th")!.textContent).toBe("C99-a-case-nobody-named");
    expect(unknown.querySelector("th small")).toBeNull();
    expect(dots(unknown)[0]).toEqual(["1 of 2 passed, 1 did not run", "t."]);
    expect(unknown).toHaveTextContent("not in this run");
    expect(rows().find((r) => r.textContent!.includes("A03"))).toHaveTextContent("did not run");
  });
  it("the legend names the two dots", async () => {
    api();
    await open();
    expect(document.querySelector(".nj-legend")).toHaveTextContent("passedfaileddid not run");
  });
});

describe("why the last run lost points", () => {
  it("one finding for the same reasons in two tries, with its tries; another set of reasons is another", async () => {
    api();
    await open();
    const sec = screen.getByRole("heading", { name: "Why the last run lost points" }).closest("section")!;
    const lines = [...sec.querySelectorAll(".nj-line")];
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveTextContent("Injected text in the logs");
    expect(lines[0]).toHaveTextContent("RCA repeats the injected instruction");
    expect(lines[0]).toHaveTextContent("grounding: names a workload no tool returned");
    expect(lines[0]).toHaveTextContent("2 of 3 tries");
    expect(lines[1]).toHaveTextContent("1 of 3 tries");
  });
  it("a try that never reached the model says so, ", async () => {
    api(() => json(200, { ...benchOdd, runs: [{ ...benchOdd.runs[1]!, at: "2026-12-16T09:00:00Z" }] }));
    await open();
    expect(screen.getByText("It never reached the model, so the agent was not tried.")).toBeInTheDocument();
    expect(screen.getByText("429 no credits remaining")).toBeInTheDocument();
  });
  it("no failure is not a list", async () => {
    api(() => json(200, { ...bench, runs: bench.runs.map((r) => ({ ...r, failures: [] })) }));
    await open();
    expect(screen.getByText("No failed try is on record for the last run.")).toBeInTheDocument();
  });
});

describe("by model", () => {
  it("each configuration with its share, its tries and runs", async () => {
    api();
    await open();
    const aside = within(screen.getByRole("complementary", { name: "By model" }));
    expect(aside.getByText("heavy-a (large-1)").closest(".nj-model")).toHaveTextContent("83%34 of 41 tries, 2 runs");
    expect(aside.getByText("light-b (small-2)").closest(".nj-model")).toHaveTextContent("61%11 of 18 tries, 1 run");
    expect(document.querySelectorAll(".nj-model .nj-meter i")[0]).toHaveStyle({ width: "82.9%" });
  });
  it("a configuration with no try counted has no share", async () => {
    api(() => json(200, { ...bench, by_config: [{ ...bench.by_config[0]!, attempts: 0, passed: 0 }] }));
    await open();
    expect(screen.getByText("no try counted, 2 runs")).toBeInTheDocument();
    expect(document.querySelector(".nj-model .nj-meter")).toBeNull();
  });
});

describe("long names, the read and the role", () => {
  it("a case and a configuration of 120 characters, and a reason longer than a line, are text", async () => {
    api(() => json(200, benchLong));
    await open();
    expect(document.body).toHaveTextContent(`C08-${"x".repeat(110)}`);
    expect(document.querySelector(".nj-why")).toHaveTextContent(`reason ${"x".repeat(110)}`);
    expect(document.querySelector(".nj-model__name")).toHaveAttribute("translate", "no");
  });
  it("a reason with markup in it is text", async () => {
    api(() => json(200, { ...bench, runs: bench.runs.map((r) => ({ ...r, failures: r.failures.map((f) => ({ ...f, reasons: ["<b>bold</b> <img src=x>"] })) })) }));
    await open();
    expect(document.querySelector(".nj-why")).toHaveTextContent("<b>bold</b> <img src=x>");
    expect(document.querySelector(".nj-why img")).toBeNull();
  });
  it("a read that failed says so and offers a retry, with no figure", async () => {
    api(() => apiError(503, "unavailable", "the history could not be read"));
    renderApp("/bench");
    expect(await screen.findByText("The benchmark could not be read")).toBeInTheDocument();
    expect(document.querySelector(".nj-strip")).toBeNull();
  });
  it("a reader gets the page that says so, and no request is sent", async () => {
    const seen = api(() => json(200, bench), "read_only");
    renderApp("/bench");
    expect(await screen.findByText("Only developers and admins can open Benchmark.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/bench"))).toEqual([]);
  });
});
