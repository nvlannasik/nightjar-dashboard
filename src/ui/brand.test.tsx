import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Bird, Eye, Wordmark } from "./brand";

const svgOf = (c: HTMLElement) => c.querySelector("svg")!;

describe("Bird", () => {
  it("is the mark of the lockup: awake, on its branch, its height from the width, hidden from a reader", () => {
    const { container } = render(<Bird width={36} />);
    const s = svgOf(container);
    expect(s).toHaveAttribute("width", "36");
    expect(s).toHaveAttribute("height", "14");
    expect(s).toHaveAttribute("viewBox", "0 41 120 46");
    expect(s).toHaveAttribute("aria-hidden", "true");
    expect(s.querySelectorAll("circle")).toHaveLength(2);
    expect(s.querySelector("rect")).not.toBeNull();
  });
  it("sits on the scene's branch when it has a class, and has no branch of its own", () => {
    const { container } = render(<Bird width={150} className="nj-perch__bird" />);
    expect(svgOf(container)).toHaveClass("nj-perch__bird");
    expect(container.querySelector("rect")).toBeNull();
  });
  it("sleeps with a line for an eye", () => {
    const { container } = render(<Bird width={150} asleep className="x" />);
    expect(container.querySelectorAll("circle")).toHaveLength(0);
    expect(container.querySelectorAll("path")).toHaveLength(2);
  });
});

describe("Eye", () => {
  it("is amber by default and the block's own eye on the block", () => {
    const { container, rerender } = render(<Eye />);
    const fills = () => [...container.querySelectorAll("circle")].map((c) => c.getAttribute("fill"));
    expect(svgOf(container)).toHaveAttribute("width", "16");
    expect(fills()).toEqual(["var(--amber)", "var(--on-amber)"]);
    rerender(<Eye size={48} onBlock />);
    expect(svgOf(container)).toHaveAttribute("width", "48");
    expect(fills()).toEqual(["var(--needs-eye)", "var(--on-needs-eye)"]);
    expect(svgOf(container)).toHaveAttribute("aria-hidden", "true");
  });
});

describe("Wordmark", () => {
  it("is an image named nightjar, as wide as its height asks", () => {
    render(<Wordmark height={20} />);
    const img = screen.getByRole("img", { name: "nightjar" });
    expect(img).toHaveAttribute("height", "20");
    expect(img).toHaveAttribute("width", "73.4");
  });
  it("is 22 high when not told", () => {
    render(<Wordmark />);
    expect(screen.getByRole("img", { name: "nightjar" })).toHaveAttribute("width", "80.8");
  });
});
