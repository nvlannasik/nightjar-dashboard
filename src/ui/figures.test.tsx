import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Bar, Facts, FactStrip, Spark } from "./figures";

const spark = (line: (number | null)[], tone?: "twilight" | "leaf") => render(<Spark line={line} tone={tone} />).container;
const dot = (c: HTMLElement) => c.querySelector<HTMLElement>(".nj-spark > i");
const paths = (c: HTMLElement) => [...c.querySelectorAll("path")].map((p) => p.getAttribute("d")!);

describe("Spark", () => {
  it("is a picture that a screen reader skips, with the dot on the newest point", () => {
    const c = spark([1, 2, 3, 4], "leaf");
    const s = c.querySelector(".nj-spark")!;
    expect(s).toHaveAttribute("aria-hidden", "true");
    expect(s).toHaveAttribute("data-tone", "leaf");
    expect(c.querySelector("svg")).toHaveAttribute("viewBox", "0 0 100 34");
    // the highest is the top (3), the lowest the bottom (31), the dot's centre is on the end
    expect(paths(c)[1]).toBe("M0 31 L33.33 21.67 L66.67 12.33 L100 3");
    expect(dot(c)!.style.top).toBe("-0.5px");
  });
  it("a flat line stands in the middle", () => {
    expect(paths(spark([5, 5, 5]))[1]).toBe("M0 17 L50 17 L100 17");
  });
  it("fewer than two points draw nothing", () => {
    expect(spark([]).querySelector(".nj-spark")).toBeNull();
    expect(spark([4]).querySelector(".nj-spark")).toBeNull();
    expect(spark([null, 4, null]).querySelector(".nj-spark")).toBeNull();
  });
  it("a null is a gap, and the dot is left out when the newest is null", () => {
    const c = spark([1, null, 3, 5, null]);
    expect(paths(c)[1]).toBe("M0 31 L0 31 M50 17 L75 3");
    expect(dot(c)).toBeNull();
  });
});

describe("FactStrip", () => {
  it("is a list of facts with their change and line, and a dash for what has no base", () => {
    const { container } = render(
      <FactStrip facts={[
        { name: "Resolved", value: "94%", change: "up 7 points", way: "better", line: [1, 2, 3] },
        { name: "Fixes that held", value: "", change: "none tried" },
        { name: "Cost", value: "$21", change: <a href="/c">16M tokens</a>, tone: "leaf", line: [3, 2, 1] },
      ]} />,
    );
    const dl = container.querySelector("dl")!;
    expect(dl).toHaveClass("nj-strip", "nj-ruled");
    expect([...dl.querySelectorAll("dt")].map((e) => e.textContent)).toEqual(["Resolved", "Fixes that held", "Cost"]);
    const [a, b, c] = dl.children as unknown as HTMLElement[];
    expect(a!.querySelector("dd b")).toHaveTextContent("94%");
    expect(a!.querySelector("small")).toHaveAttribute("data-way", "better");
    expect(a!.querySelector(".nj-spark")).not.toBeNull();
    expect(b!.querySelector("dd b")).toHaveTextContent("—");
    expect(b!.querySelector("small")).toHaveTextContent("none tried");
    expect(b!.querySelector(".nj-spark")).toBeNull();
    expect(c!.querySelector("small")).toContainElement(screen.getByRole("link", { name: "16M tokens" }));
    expect(c!.querySelector(".nj-spark")).toHaveAttribute("data-tone", "leaf");
  });
});

describe("Facts", () => {
  it("is a list of a name, a figure and what it counts", () => {
    const { container } = render(<Facts facts={[{ name: "Investigated", value: "10", note: "8 resolved" }, { name: "Held", value: "3 of 4" }]} />);
    expect(container.querySelector("dl")).toHaveClass("nj-facts");
    expect(container.querySelector("dd b")).toHaveTextContent("10");
    expect(container.querySelector("dd small")).toHaveTextContent("8 resolved");
    expect(container.querySelectorAll("dd small")).toHaveLength(1);
  });
});

describe("Bar", () => {
  const bar = (of: number, value: number) => render(<Bar of={of} value={value} />).container;
  it("is a mark as wide as its share of `of`, and the number behind it", () => {
    const c = bar(40, 10);
    expect(c.querySelector(".nj-bar-mark")).toHaveStyle({ width: "25%" });
    expect(c).toHaveTextContent("10");
  });
  it("draws no bar and a dash for a value that is not a number", () => {
    for (const v of [NaN, Infinity, -Infinity]) {
      const c = bar(10, v);
      expect(c.querySelector(".nj-bar-mark")).toBeNull();
      expect(c).toHaveTextContent("—");
    }
  });
  it("is never under 2%, nor over the whole", () => {
    expect(bar(100, 0).querySelector<HTMLElement>(".nj-bar-mark")!.style.width).toBe("2%");
    expect(bar(0, 5).querySelector<HTMLElement>(".nj-bar-mark")!.style.width).toBe("2%");
    expect(bar(10, 50).querySelector<HTMLElement>(".nj-bar-mark")!.style.width).toBe("100%");
  });
});
