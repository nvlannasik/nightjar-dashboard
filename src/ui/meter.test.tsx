import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Meter } from "./meter";

describe("the meter", () => {
  it("is a bar of parts as wide as their shares, for the eye only, each in its colour", () => {
    const { container } = render(<Meter xl parts={[{ fill: "c1", pct: 48.44 }, { fill: "hot", pct: 6 }, { fill: "free", pct: 8.4 }]} />);
    const bar = container.firstElementChild!;
    expect(bar).toHaveClass("nj-meter", "nj-meter--xl");
    expect(bar).toHaveAttribute("aria-hidden", "true");
    expect([...bar.children].map((i) => [i.className, (i as HTMLElement).style.width])).toEqual([["nj-c1", "48.4%"], ["nj-hot", "6%"], ["nj-free", "8.4%"]]);
  });
  it("a share under 0 or over 100 is held to the bar", () => {
    const { container } = render(<Meter parts={[{ fill: "calm", pct: -3 }, { fill: "warm", pct: 140 }]} />);
    expect([...container.firstElementChild!.children].map((i) => (i as HTMLElement).style.width)).toEqual(["0%", "100%"]);
  });
});
