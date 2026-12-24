import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sev, State, Track } from "./status";

describe("Sev", () => {
  const level = (s: string | null) => render(<Sev severity={s} />).container.querySelector("svg")!;
  it("draws the bars of its class and names the severity as it came, with a capital", () => {
    const high = level("high");
    expect(high).toHaveClass("nj-sev");
    expect(high).toHaveAttribute("data-level", "2");
    expect(high).toHaveAttribute("role", "img");
    expect(high).toHaveAttribute("aria-label", "High");
    expect(high.querySelectorAll("rect")).toHaveLength(3);
    expect(level("CRITICAL")).toHaveAttribute("data-level", "3");
    expect(level("warning")).toHaveAttribute("data-level", "2");
    expect(level("medium")).toHaveAttribute("data-level", "1");
    expect(level("medium")).toHaveAttribute("aria-label", "Medium");
  });
  it("has no bars for none, and says Unrated", () => {
    expect(level(null)).toHaveAttribute("data-level", "0");
    expect(level(null)).toHaveAttribute("aria-label", "Unrated");
    expect(level("  ")).toHaveAttribute("aria-label", "Unrated");
  });
});

describe("Track", () => {
  it("is one picture with a name, four places, each with its step", () => {
    render(<Track steps={["done", "done", "working", "todo"]} label="The fix is being checked" />);
    const t = screen.getByRole("img", { name: "The fix is being checked" });
    expect(t).toHaveClass("nj-track");
    expect([...t.querySelectorAll("i")].map((i) => i.dataset.step)).toEqual(["done", "done", "working", "todo"]);
    expect(t.querySelector(".nj-turn")).not.toBeNull();
  });
  it("draws the eye where a person is needed and nothing for a plain step", () => {
    const { container } = render(<Track steps={["done", "done", "needs", "todo"]} label="x" />);
    const [a, , c] = container.querySelectorAll("i");
    expect(a!.querySelector("svg")).toBeNull();
    expect(c!.querySelector("svg circle")).not.toBeNull();
  });
});

describe("State", () => {
  it("is the words with the mark of its kind, and the kind in data-state", () => {
    const { container } = render(<State kind="held">Fixed by the agent</State>);
    const s = screen.getByText("Fixed by the agent");
    expect(s).toHaveClass("nj-state");
    expect(s).toHaveAttribute("data-state", "held");
    expect(container.querySelector("svg.nj-icon")).not.toBeNull();
  });
  it.each(["working", "cleared", "none", "failed"] as const)("%s has an icon, needs has the eye", (kind) => {
    const { container } = render(<State kind={kind}>x</State>);
    expect(container.querySelector("svg.nj-icon")).not.toBeNull();
  });
  it("needs has the eye, and bare has no mark where the track shows it", () => {
    expect(render(<State kind="needs">Needs you</State>).container.querySelector("svg circle")).not.toBeNull();
    const bare = render(<State kind="needs" bare>Needs you</State>).container;
    expect(bare.querySelector("svg")).toBeNull();
    expect(bare.firstElementChild).toHaveAttribute("data-state", "needs");
  });
});
