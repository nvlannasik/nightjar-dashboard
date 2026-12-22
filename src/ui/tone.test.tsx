import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Dash, SeverityBadge, StateBadge, ToneBadge, tone } from "./tone";

describe("tone", () => {
  it("passes the four tone names through", () => {
    for (const t of ["critical", "warning", "info", "ok"]) expect(tone(t)).toBe(t);
  });
  it("gives every assessed severity a tone, medium and low as info", () => {
    expect(tone("critical")).toBe("critical");
    expect(tone("high")).toBe("warning");
    expect(tone("medium")).toBe("info");
    expect(tone("low")).toBe("info");
  });
  it("never says a severity is good news", () => {
    for (const s of ["critical", "high", "medium", "low", "warning", "info"]) expect(tone(s)).not.toBe("ok");
  });
  it("gives the verdicts and statuses theirs, and inconclusive none", () => {
    expect(tone("recovered")).toBe("ok");
    expect(tone("unchanged")).toBe("warning");
    expect(tone("worse")).toBe("critical");
    expect(tone("inconclusive")).toBe("");
    expect(tone("succeeded")).toBe("ok");
    expect(tone("failed")).toBe("critical");
    expect(tone("rejected")).toBe("critical");
    expect(tone("executing")).toBe("warning");
    expect(tone("proposed")).toBe("info");
  });
  it("does not leak Object.prototype: severity text is not trusted", () => {
    for (const s of ["constructor", "toString", "__proto__", "hasOwnProperty"]) expect(tone(s)).toBe("");
  });
  it("is silent on what it does not know, and ignores case", () => {
    expect(tone("whatever")).toBe("");
    expect(tone(null)).toBe("");
    expect(tone("CRITICAL")).toBe("critical");
  });
});

describe("badges", () => {
  it("a ToneBadge shows the word and takes its tone from it", () => {
    render(<ToneBadge label="worse" />);
    expect(screen.getByText("worse")).toHaveAttribute("data-tone", "critical");
  });
  it("a ToneBadge can be given a tone, and has none for an unknown word", () => {
    render(<><ToneBadge label="check pending" tone="info" /><ToneBadge label="inconclusive" /></>);
    expect(screen.getByText("check pending")).toHaveAttribute("data-tone", "info");
    expect(screen.getByText("inconclusive")).not.toHaveAttribute("data-tone");
  });
  it("a severity is its word with a tone, and a dash when unknown", () => {
    const { rerender } = render(<SeverityBadge severity="high" />);
    expect(screen.getByText("high")).toHaveAttribute("data-tone", "warning");
    rerender(<SeverityBadge severity={null} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText("high")).not.toBeInTheDocument();
  });
  it("firing is emphasised by weight and resolved steps back, neither is a tone", () => {
    const { rerender } = render(<StateBadge resolvedAt={null} />);
    expect(screen.getByText("firing")).toHaveAttribute("data-live");
    expect(screen.getByText("firing")).not.toHaveAttribute("data-tone");
    rerender(<StateBadge resolvedAt="2026-12-22T08:00:00Z" />);
    expect(screen.getByText("resolved")).toHaveAttribute("data-done");
    expect(screen.getByText("resolved")).not.toHaveAttribute("data-tone");
  });
  it("a dash is quiet text", () => {
    render(<Dash />);
    expect(screen.getByText("—")).toHaveClass("meta");
  });
});
