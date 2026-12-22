import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { DonutChart } from "./DonutChart";
import { LineChart } from "./LineChart";
import { ShareBar } from "./ShareBar";

const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>).container;
const series = [{ label: "05-19", value: 14 }, { label: "05-26", value: 9 }, { label: "06-02", value: 22 }];
const split = [
  { label: "critical", value: 12, tone: "critical", href: "/incidents?severity=critical" },
  { label: "warning", value: 31, tone: "warning" },
  { label: "info", value: 7, tone: "info" },
];

describe("LineChart", () => {
  it("one column, tick and dot per point; the count is published for both grids", () => {
    const c = wrap(<LineChart points={series} label="incidents per day" />);
    expect(c.querySelectorAll(".chart-col")).toHaveLength(3);
    expect(c.querySelectorAll(".chart-tick")).toHaveLength(3);
    expect(c.querySelectorAll(".chart-dot")).toHaveLength(3);
    expect(c.querySelector("figure")).toHaveStyle("--n: 3");
  });
  it("the dot's height and the line's vertex come from the same number", () => {
    const c = wrap(<LineChart points={series} label="x" />);
    const cols = [...c.querySelectorAll<HTMLElement>(".chart-col")];
    expect(cols.map((e) => e.style.getPropertyValue("--h"))).toEqual(["63.6%", "40.9%", "100%"]);
    expect(c.querySelector(".chart-stroke")).toHaveAttribute("points", "16.67,36.4 50,59.1 83.33,0");
    expect(c.querySelector("svg")).toHaveAttribute("preserveAspectRatio", "none");
  });
  it("marks the period in progress and the peak, each once", () => {
    const c = wrap(<LineChart points={series} label="x" />);
    expect([...c.querySelectorAll(".chart-col")].map((e) => e.hasAttribute("data-current"))).toEqual([false, false, true]);
    expect([...c.querySelectorAll(".chart-col")].map((e) => e.hasAttribute("data-peak"))).toEqual([false, false, true]);
    expect(screen.getByText(/the last point is the period in progress/)).toBeInTheDocument();
  });
  it("the whole series is readable without seeing it", () => {
    wrap(<LineChart points={series} label="incidents per day" />);
    expect(screen.getByRole("img", { name: "incidents per day: 05-19 14, 05-26 9, 06-02 22" })).toBeInTheDocument();
  });
  it("every column keeps its period and value as a title for a pointer", () => {
    const c = wrap(<LineChart points={series} label="x" />);
    expect(c.querySelector(".chart-col")).toHaveAttribute("title", "05-19: 14");
  });
  it("thinning marks are counted from the end and the axis is hidden from assistive tech", () => {
    const c = wrap(<LineChart points={[1, 2, 3, 4].map((v, i) => ({ label: "abcd"[i]!, value: v }))} label="x" />);
    expect([...c.querySelectorAll(".chart-tick")].map((e) => e.hasAttribute("data-thin"))).toEqual([true, false, true, false]);
    expect(c.querySelector(".chart-axis")).toHaveAttribute("aria-hidden", "true");
    expect(c.querySelector(".chart-axis")).not.toHaveAttribute("data-dense");
  });
  it("a dense series says so", () => {
    const c = wrap(<LineChart points={Array.from({ length: 31 }, (_, i) => ({ label: `d${i}`, value: i % 3 }))} label="x" />);
    expect(c.querySelector(".chart-axis")).toHaveAttribute("data-dense");
    expect(c.querySelectorAll(".chart-tick[data-thin4]").length).toBeGreaterThan(0);
  });
  it("an empty series is a labelled blank with no drawing and no NaN", () => {
    const c = wrap(<LineChart points={[]} label="x" />);
    expect(screen.getByText("no data yet")).toBeInTheDocument();
    expect(c.querySelector("svg")).toBeNull();
    expect(c.innerHTML).not.toMatch(/NaN|Infinity/);
  });
  it("one point is a dot with no line; an all-zero series survives the scale", () => {
    expect(wrap(<LineChart points={[series[0]!]} label="x" />).querySelector("svg")).toBeNull();
    const z = wrap(<LineChart points={[{ label: "a", value: 0 }, { label: "b", value: 0 }]} label="x" />);
    expect(z.querySelector(".chart-stroke")).toHaveAttribute("points", "25,100 75,100");
    expect(z.querySelector("[data-peak]")).toBeNull();
  });
  it("labels are text, never markup", () => {
    const c = wrap(<LineChart points={[{ label: "<script>alert(1)</script>", value: 3 }]} label="x" />);
    expect(c.querySelector("script")).toBeNull();
    expect(c.querySelector(".chart-tick")).toHaveTextContent("<script>alert(1)</script>");
  });
});

describe("ShareBar", () => {
  it("a segment per slice, grown by its own value, with a zero slice in the legend only", () => {
    const c = wrap(<ShareBar slices={[...split, { label: "none", value: 0, tone: "" }]} label="by severity" />);
    expect([...c.querySelectorAll<HTMLElement>(".share-bar > span")].map((e) => e.style.getPropertyValue("--w"))).toEqual(["12", "31", "7"]);
    expect(c.querySelectorAll(".share-legend li")).toHaveLength(4);
    expect(within(c.querySelectorAll<HTMLElement>(".share-legend li")[3]!).getByText("0")).toBeInTheDocument();
  });
  it("severity is never colour alone: each slice prints its name and count, and the bar is named", () => {
    wrap(<ShareBar slices={split} label="incidents by severity" />);
    expect(screen.getByRole("img", { name: "incidents by severity: critical 12, warning 31, info 7" })).toBeInTheDocument();
    expect(screen.getByText("warning")).toBeInTheDocument();
    expect(screen.getByText("31")).toBeInTheDocument();
  });
  it("only a slice with somewhere to go is a link, and it says where", () => {
    wrap(<ShareBar slices={split} label="x" />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "critical: 12 incidents" })).toHaveAttribute("href", "/incidents?severity=critical");
  });
  it("a slice with no tone can lead, and can state its value its own way", () => {
    const c = wrap(<ShareBar slices={[{ label: "Input", value: 90, tone: "", lead: true, display: "90 · 90%" }, { label: "Output", value: 10, tone: "" }]} label="x" />);
    expect(c.querySelector(".share-bar > span[data-lead]")).not.toBeNull();
    expect(c.querySelector("li[data-lead]")).toHaveTextContent("Input90 · 90%");
    expect(screen.getByRole("img")).toHaveAccessibleName("x: Input 90 · 90%, Output 10");
  });
  it("an empty or all-zero breakdown is a sentence, never NaN", () => {
    for (const slices of [[], [{ label: "a", value: 0, tone: "" }], [{ label: "a", value: Number.NaN, tone: "" }]]) {
      const c = wrap(<ShareBar slices={slices} label="x" />);
      expect(c).toHaveTextContent("no data yet");
      expect(c.innerHTML).not.toMatch(/NaN|Infinity/);
    }
  });
  it("a slice label is text", () => {
    expect(wrap(<ShareBar slices={[{ label: "<img src=x>", value: 1, tone: "" }]} label="x" />).querySelector("img")).toBeNull();
  });
});

describe("DonutChart", () => {
  it("an arc per drawn slice, the total in the hole, the legend as the reading", () => {
    const c = wrap(<DonutChart slices={split} label="incidents by severity" />);
    const arcs = [...c.querySelectorAll(".donut-arc")];
    expect(arcs.map((a) => a.getAttribute("stroke-dasharray"))).toEqual(["23.2 76.8", "61.2 38.8", "13.2 86.8"]);
    expect(arcs.map((a) => a.getAttribute("stroke-dashoffset"))).toEqual(["0", "-24", "-86"]);
    expect(arcs.map((a) => a.getAttribute("data-tone"))).toEqual(["critical", "warning", "info"]);
    expect(c.querySelector(".donut-total")).toHaveTextContent("50total");
    expect(screen.getByRole("img", { name: "incidents by severity: critical 12, warning 31, info 7" })).toBeInTheDocument();
  });
  it("a legend row links where it has somewhere to go", () => {
    wrap(<DonutChart slices={split} label="x" />);
    expect(screen.getByRole("link", { name: "critical: 12 incidents" })).toHaveAttribute("href", "/incidents?severity=critical");
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
  it("one slice is a closed ring; none, or all zero, says so without dividing by zero", () => {
    expect(wrap(<DonutChart slices={[{ label: "critical", value: 5, tone: "critical" }]} label="x" />).querySelector(".donut-arc"))
      .toHaveAttribute("stroke-dasharray", "100 0");
    for (const slices of [[], [{ label: "a", value: 0, tone: "" }]]) {
      const c = wrap(<DonutChart slices={slices} label="x" />);
      expect(c).toHaveTextContent("no data yet");
      expect(c.innerHTML).not.toMatch(/NaN|Infinity/);
    }
  });
  it("a slice label is text", () => {
    expect(wrap(<DonutChart slices={[{ label: "<img src=x>", value: 1, tone: "" }]} label="x" />).querySelector("img")).toBeNull();
  });
});
