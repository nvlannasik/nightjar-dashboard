import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { Delta, StatList } from "./stats";

const delta = (current: number | null, previous: number | null, better: "lower" | "higher", extra = {}) =>
  render(<Delta current={current} previous={previous} better={better} vs="prev 30d" {...extra} />).container;

describe("Delta", () => {
  it("reports the direction it moved and whether that is good news", () => {
    // more open incidents is bad news
    const up = delta(15, 10, "lower");
    expect(up.querySelector(".delta")).toHaveAttribute("data-dir", "up");
    expect(up.querySelector(".delta")).toHaveAttribute("data-tone", "critical");
    expect(up).toHaveTextContent("5vs prev 30d");
  });
  it("down can be good news: direction and judgement are separate inputs", () => {
    const d = delta(8, 18, "lower");
    expect(d.querySelector(".delta")).toHaveAttribute("data-dir", "down");
    expect(d.querySelector(".delta")).toHaveAttribute("data-tone", "ok");
  });
  it("a shorter time to resolve is good news even though the arrow points down", () => {
    const d = delta(10 * 60_000, 30 * 60_000, "lower", { unit: "duration" });
    expect(d.querySelector(".delta")).toHaveAttribute("data-tone", "ok");
    expect(d).toHaveTextContent("20m");
  });
  it("an unchanged figure gets an arrow and no tone", () => {
    const d = delta(10, 10, "lower");
    expect(d.querySelector(".delta")).toHaveAttribute("data-dir", "flat");
    expect(d.querySelector(".delta")).not.toHaveAttribute("data-tone");
  });
  it("draws nothing against a zero or null previous, or a null current", () => {
    expect(delta(9, 0, "lower")).toBeEmptyDOMElement();
    expect(delta(9, null, "lower")).toBeEmptyDOMElement();
    expect(delta(null, 9, "lower")).toBeEmptyDOMElement();
  });
  it("counts percentage points as pp", () => {
    expect(delta(60, 50, "higher", { unit: "pp" })).toHaveTextContent("10pp");
  });
});

describe("StatList", () => {
  const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);
  it("is a description list of label and figure, with an optional sub-line", () => {
    const { container } = wrap(<StatList items={[{ label: "Total", value: "54", sub: "last 30 days" }, { label: "Resolved", value: "51" }]} />);
    expect(container.querySelector("dl.stats")).not.toBeNull();
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getByText("last 30 days")).toBeInTheDocument();
  });
  it("only a stat with somewhere to go is a link, and the link says where", () => {
    const { container } = wrap(<StatList items={[
      { label: "Open", value: "3", href: "/incidents?state=open", hrefLabel: "Open: see the 3 incidents still firing" },
      { label: "Resolved", value: "7" },
    ]} />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Open: see the 3 incidents still firing" })).toHaveAttribute("href", "/incidents?state=open");
    expect(container.querySelectorAll("[data-linked]")).toHaveLength(1);
  });
  it("a tone goes through the allowlist, a lead is marked, the variant is a class", () => {
    const { container } = wrap(<StatList variant="facts" items={[
      { label: "Open", value: "3", tone: "critical", lead: true },
      { label: "Odd", value: "1", tone: "bogus" },
    ]} />);
    expect(container.querySelector("dl")).toHaveClass("stats", "facts");
    expect(container.querySelectorAll(".stat")[0]).toHaveAttribute("data-tone", "critical");
    expect(container.querySelectorAll(".stat")[0]).toHaveAttribute("data-lead");
    expect(container.querySelectorAll(".stat")[1]).not.toHaveAttribute("data-tone");
  });
  it("shows a delta beside the label", () => {
    wrap(<StatList items={[{ label: "Total", value: "54", delta: <Delta current={54} previous={41} better="lower" /> }]} />);
    expect(screen.getByText("13")).toHaveClass("delta");
  });
});
