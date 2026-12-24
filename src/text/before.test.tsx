import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { analysisOf } from "./RcaView";
import { Rca } from "../test/rca";

const REPORT = ["*⚡ TL;DR*", "Orders-api restarts after the rollout.", "", "*📍 Root Cause*", "1. *Symptom:* the pods restart", "", "*📊 Evidence*", "• exit code 137 — _k8s_ `shop/orders-api`", "", "*🚫 Ruled Out*", "• a bad image — same digest"];
const TALK = "The guard is right: a control-plane node is never drained, and I removed that wording. Complete RCA:";
const text = (...before: string[]) => [...before, ...REPORT].join("\n");
const titles = (t: string) => analysisOf(t).parts.map((p) => p.title);
const dom = (t: string) => render(<Rca text={t} />).container;

const CASES: [string, string][] = [
  ["the model answers the harness first", text(TALK, "", "---", "", "*🔴 Severity:* `High`", "")],
  ["a bracket line", text("*[SOURCE: Alertmanager webhook — automated incident investigation]*", "", "🟠 *Severity:* `High` (impact while active; already recovered)", "")],
  ["other bracket lines", text("*[RCA]*", "*[OUTPUT START]*", "", "*[emoji placeholder removed]*", "")],
  ["sentences, a bracket line, the severity", text(TALK, "", "*[RCA]*", "", "🟡 *Severity:* `Medium`", "")],
  ["a space inside the bold", text("* Severity:* `Critical`", "")],
  ["an arrow", text("🔴 → *🟠 Severity:* `High`", "")],
  ["no label at all", text("🔴 Critical", "")],
  ["a rule among the talk", text("I looked.", "***", "___", "And decided.", "")],
];

describe("what stands before the report", () => {
  it.each(CASES)("%s: the first section is the first of the template, and nothing is lost", (_n, t) => {
    expect(titles(t)[0]).toBe("In short");
  });
  it("the talk becomes one section at the very end, after Ruled out, with every word and its brackets", () => {
    const t = text(TALK, "", "---", "", "*[RCA]*", "*[OUTPUT START]*", "", "🟡 *Severity:* `Medium`", "");
    const p = analysisOf(t).parts;
    expect(p.at(-1)!.title).toBe("Before the report");
    expect(p.at(-1)!.late).toBe(true);
    const c = dom(t);
    const sec = within(c).getByRole("heading", { name: "Before the report" }).closest("section")!;
    expect(sec).toHaveTextContent(TALK);
    expect(sec).toHaveTextContent("[RCA]");
    expect(sec).toHaveTextContent("[OUTPUT START]");
    expect(sec).not.toHaveTextContent("Severity");
    expect(c.textContent).not.toContain("---");
    const heads = [...c.querySelectorAll("h2")].map((h) => h.textContent);
    expect(heads.indexOf("Before the report")).toBeGreaterThan(heads.indexOf("Ruled out"));
  });
  it("the verdicts of every labelled shape join the rating; a line with no label stays in the talk", () => {
    for (const [line, value] of [["* Severity:* `Critical`", "Critical"], ["🔴 → *🟠 Severity:* `High`", "High"], ["🟡 *Severity:* `Medium`", "Medium"], ["🟠 *Severity:* `High` (impact while active)", "High (impact while active)"], ["🔴 *Severity:* `High` (impact while active; already recovered)", "High (impact while active; already recovered)"]] as const) {
      const c = dom(text("The talk.", "", line, ""));
      expect(within(c).getByRole("heading", { name: "As the agent rated it" }).closest("section")).toHaveTextContent(new RegExp(`^As the agent rated itSeverity${value.replace(/[()]/g, "\\$&")}$`));
      expect(within(c).getByRole("heading", { name: "Before the report" }).closest("section")).not.toHaveTextContent("Severity");
    }
    const c = dom(text("🔴 Critical", ""));
    expect(within(c).getByRole("heading", { name: "Before the report" }).closest("section")).toHaveTextContent("🔴 Critical");
    expect(within(c).queryByRole("heading", { name: "As the agent rated it" })).toBeNull();
  });
  it("a labelled line that is talk is not a rating", () => {
    const c = dom(text("Severity: I think it is the limit.", ""));
    expect(within(c).queryByRole("heading", { name: "As the agent rated it" })).toBeNull();
    expect(within(c).getByRole("heading", { name: "Before the report" }).closest("section")).toHaveTextContent("Severity: I think it is the limit.");
  });
  it("a fence on one line does not hide the heading after it, and a fence before the report keeps what is in it", () => {
    const c = dom(text("Run ```kubectl get pods``` first.", ""));
    expect(titles(text("Run ```kubectl get pods``` first.", ""))[0]).toBe("In short");
    expect(within(c).getByRole("heading", { name: "Before the report" }).closest("section")).toHaveTextContent("kubectl get pods");
    const f = dom(text("```", "Severity: High", "```", ""));
    expect(within(f).getByRole("heading", { name: "Before the report" }).closest("section")).toHaveTextContent("Severity: High");
    expect(within(f).queryByRole("heading", { name: "As the agent rated it" })).toBeNull();
  });
  it("there is no such section when nothing is left", () => {
    expect(titles(text("---", "", "*🔴 Severity:* `High`", "")).includes("Before the report")).toBe(false);
  });
  it("a rule line is printed nowhere, but a rule inside a fence is code", () => {
    const c = dom(["*Root Cause*", "x", "---", "", "*Evidence*", "```", "---", "```", "• a — b"].join("\n"));
    expect(c.textContent!.match(/---/g)).toHaveLength(1);
  });
  it("a heading in brackets is shown without them", () => {
    const t = [...REPORT, "", "*[Other notes]*", "Something else.", "", "*[RCA]*", "More."].join("\n");
    expect(titles(t)).toContain("Other notes");
    expect(titles(t)).toContain("RCA");
    expect(titles(t).some((x) => /[[\]]/.test(x))).toBe(false);
  });
  it("a first line with a warning is the agent's note, and stays first", () => {
    const t = text("⚠️ The investigation hit its budget.", "", TALK, "");
    expect(titles(t)[0]).toBe("A note from the agent");
    expect(titles(t)[1]).toBe("In short");
    expect(titles(t).at(-1)).toBe("Before the report");
    expect(analysisOf(t).parts.find((p) => p.id === "rca")!.title).toBe("Why it happens");
    expect(analysisOf(t).lede).toBe("Orders-api restarts after the rollout.");
  });
  it("a text with no heading of the template stays one section", () => {
    expect(titles(`${TALK}\n\n*[RCA]*\n\nNothing else.`)).toEqual(["The analysis"]);
  });
  it("the night's sentence is the first of the TL;DR, whatever stands before it", () => {
    expect(analysisOf(CASES[0]![1]).lede).toBe("Orders-api restarts after the rollout.");
  });
  it.each(CASES)("every word of %s is on the page, but the rules", (_n, t) => {
    const nodes: string[] = [];
    const walk = document.createTreeWalker(dom(t), NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) nodes.push(n.textContent!);
    const page = ` ${nodes.join(" ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
    const words = t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((w) => w && !/^\d{1,2}$/.test(w) && !["symptom", "tl", "dr", "root", "cause"].includes(w));
    for (const w of words) expect(page.includes(` ${w} `), `"${w}" is missing`).toBe(true);
  });
});
