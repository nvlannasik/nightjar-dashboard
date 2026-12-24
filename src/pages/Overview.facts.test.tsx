import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { overview } from "../test/fixtures";
import { overviewEmpty, overviewReal, realOpen, realResolved } from "../test/overviews";
import { mount, readerInJakarta, quiet } from "../test/overview";
import type { O } from "../test/overview";

readerInJakarta();
const fact = (name: string) => screen.getByText(name, { selector: "dt" }).closest<HTMLElement>("div")!;
const text = (name: string) => fact(name).querySelector("dd")!.textContent;
const withVerdicts = (v: Partial<O["verdicts"]>, remediations?: O["remediations"]): O => ({ ...overview, verdicts: { recovered: 0, unchanged: 0, worse: 0, inconclusive: 0, pending: 0, ...v }, ...(remediations ? { remediations } : {}) });

describe("the four facts, drawn", () => {
  it("Resolved is the share of the window, with the points against the window before, in the way it moved", async () => {
    await mount();
    // 51 of 54 is 94%; the window before had 36 of 41, 88%.
    expect(text("Resolved")).toBe("94%up 6 points");
    expect(fact("Resolved").querySelector("small")).toHaveAttribute("data-way", "better");
  });
  it("Time to resolve is the mean with how much faster it is", async () => {
    await mount();
    expect(text("Time to resolve")).toBe("47m15m faster");
    expect(fact("Time to resolve").querySelector("small")).toHaveAttribute("data-way", "better");
  });
  it("Fixes that held is recovered of those that concluded, and a fix that made it worse leads to those", async () => {
    await mount();
    expect(text("Fixes that held")).toBe("6 of 101 made it worse");
    const link = within(fact("Fixes that held")).getByRole("link", { name: "1 made it worse" });
    expect(link).toHaveAttribute("href", "/incidents?verdict=worse");
    expect(fact("Fixes that held").querySelector("small")).toHaveAttribute("data-way", "worse");
  });
  it("Model cost is the priced buckets in dollars with the tokens under it", async () => {
    await mount();
    expect(text("Model cost")).toBe("$21.3716.6M tokens");
  });
  it("each fact has its line, drawn from the series", async () => {
    await mount();
    expect(document.querySelectorAll(".nj-strip .nj-spark")).toHaveLength(4);
    expect(fact("Resolved").querySelector(".nj-spark")).toHaveAttribute("data-tone", "leaf");
    expect(fact("Model cost").querySelector(".nj-spark")).toHaveAttribute("data-tone", "twilight");
  });
  it("the lines are running figures: quiet days do not cut them to pieces", async () => {
    await mount();
    for (const name of ["Resolved", "Time to resolve"]) {
      const d = fact(name).querySelector(".nj-spark path[stroke]")!.getAttribute("d")!;
      expect(d.match(/M/g)).toHaveLength(1);
    }
  });
  it("what the old Overview showed and the new one drops is not there", async () => {
    await mount();
    for (const gone of ["Replies", "Made it worse", "Outcomes", "Token usage", "updates every 60s"]) expect(screen.queryByText(gone)).toBeNull();
    expect(document.querySelector("svg.chart-donut, .chart-card, .stats")).toBeNull();
  });
});

describe("a figure without a base is a dash with its reason, never a 0", () => {
  it("a window with no incidents", async () => {
    await mount({ overview: { ...overviewEmpty, tokens: { ...overviewEmpty.tokens, calls: 4, input: 10, output: 5 } }, open: realOpen, resolved: realResolved });
    expect(text("Resolved")).toBe("—no incidents");
    expect(text("Time to resolve")).toBe("—none resolved");
    expect(text("Fixes that held")).toBe("—none tried");
  });
  it("no window before says nothing about change; the same share says 'as before'", async () => {
    await mount({ overview: { ...overview, previous: { ...overview.previous, total: 0, open: 0, mttr_ms: null } } });
    expect(text("Resolved")).toBe("94%");
    expect(text("Time to resolve")).toBe("47m");
  });
  it("the same share is 'as before'", async () => {
    await mount({ overview: { ...overview, previous: { ...overview.previous, total: 54, open: 3 } } });
    expect(text("Resolved")).toBe("94%as before");
  });
  it("a difference that rounds to no seconds is as before, not '0s faster'", async () => {
    await mount({ overview: { ...overview, mttr_ms: overview.previous.mttr_ms! + 400 } });
    expect(text("Time to resolve")).toBe("1h 2mas before");
  });
  it("a lower share is down, and a longer time is slower, both the way of the worse", async () => {
    await mount({ overview: { ...overview, resolved: 45, previous: { total: 54, open: 3, mttr_ms: 32 * 60_000, feedback_total: 0 } } });
    expect(text("Resolved")).toBe("83%down 11 points");
    expect(fact("Resolved").querySelector("small")).toHaveAttribute("data-way", "worse");
    expect(text("Time to resolve")).toBe("47m15m slower");
    expect(fact("Time to resolve").querySelector("small")).toHaveAttribute("data-way", "worse");
  });
  it.each([
    ["nothing concluded, two being checked", { pending: 2 }, undefined, "—2 being checked"],
    ["nothing concluded and no remediation ran", {}, { succeeded: 0, failed: 0 }, "—none tried"],
    ["nothing concluded, but one without a verdict", { inconclusive: 1 }, { succeeded: 1, failed: 0 }, "—1 without a verdict"],
    ["nothing concluded, nothing pending, a remediation ran", {}, { succeeded: 1, failed: 0 }, "—none concluded"],
    ["all held", { recovered: 4 }, undefined, "4 of 4"],
    ["one made it worse outranks the checks", { recovered: 1, worse: 1, pending: 3 }, undefined, "1 of 21 made it worse"],
    ["being checked outranks no verdict", { recovered: 2, unchanged: 1, pending: 2, inconclusive: 1 }, undefined, "2 of 32 being checked"],
    ["without a verdict", { recovered: 2, inconclusive: 1 }, undefined, "2 of 21 without a verdict"],
  ])("Fixes that held, %s", async (_n, v, rem, expected) => {
    await mount({ overview: withVerdicts(v, rem) });
    expect(text("Fixes that held")).toBe(expected);
  });
  it("the cost with no price at all is called Tokens, and counts the calls", async () => {
    await mount({ overview: overviewReal, open: realOpen, resolved: realResolved });
    expect(text("Tokens")).toBe("2.05Min 410 calls");
    expect(screen.queryByText("Model cost", { selector: "dt" })).toBeNull();
  });
  it("no model call is a dash and says so", async () => {
    await mount({ overview: quiet(overview) });
    expect(text("Model cost")).toBe("—no model calls");
    expect(fact("Model cost").querySelector(".nj-spark")).toBeNull();
  });
  it("a line with fewer than two points is not drawn, and a null is a gap", async () => {
    await mount({ overview: overviewReal, open: realOpen, resolved: realResolved });
    // no check in the window: nothing to draw for the fixes
    expect(fact("Fixes that held").querySelector(".nj-spark")).toBeNull();
    expect(fact("Resolved").querySelector(".nj-spark")).not.toBeNull();
  });
  it("one point is not a line", async () => {
    await mount({ overview: { ...overview, series: overview.series.map((p, i, all) => ({ ...p, mttr_ms: i === all.length - 1 ? 5 * 60_000 : null })) } });
    expect(fact("Time to resolve").querySelector(".nj-spark")).toBeNull();
    expect(fact("Resolved").querySelector(".nj-spark")).not.toBeNull();
  });
});
