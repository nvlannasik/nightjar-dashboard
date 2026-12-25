import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Week, type WeekPoint } from "./week";

const pts = (vs: (number | null)[]): WeekPoint[] => vs.map((value, i) => ({ value, read: `point ${i}: ${value ?? "no report"}` }));
const table = { caption: "the week", head: ["Until", "Lowest"] as [string, string], rows: [["a", "1"]] as [string, string][] };
const draw = (vs: (number | null)[], mark?: { value: number; text: string }) => render(<Week points={pts(vs)} label="the week of a host" mark={mark} table={table} />);
const path = (cls: string) => document.querySelector(`.${cls}`)?.getAttribute("d");

describe("the week", () => {
  it("draws a line, a ground under it and the newest point as a dot; the picture is for the eye", () => {
    draw([200, 300, 250, 150]);
    expect(path("nj-week__line")).toMatch(/^M0 /);
    expect(path("nj-week__ground")).toMatch(/^M0 100 L0 /);
    expect(document.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(document.querySelector(".nj-week__dot")).not.toBeNull();
  });
  it("breaks the line where nothing was reported, and says so in the gap only when it is wide enough", () => {
    draw([200, null, null, 250, 260, null, null, null, null, 150]);
    expect((path("nj-week__line")!.match(/M/g) ?? []).length).toBe(3);
    expect(document.querySelectorAll(".nj-week__gap")).toHaveLength(2);
    // two silent periods have no words, four have
    expect(screen.getAllByText("no report")).toHaveLength(1);
  });
  it("a silent end is not drawn as a dot, and a lone point is a piece of its own", () => {
    draw([200, 250, null]);
    expect(document.querySelector(".nj-week__dot")).toBeNull();
    expect(document.querySelectorAll(".nj-week__gap")).toHaveLength(1);
  });
  it("a lone point between two gaps is a stroked dot, not a bare moveto", () => {
    draw([null, 200, null, 150, 160]);
    expect(path("nj-week__line")).toMatch(/^M25 \S+ L25 \S+ M75 /);
    // and it is seen: a mark of its own stands on it
    expect((document.querySelector(".nj-week__lone") as HTMLElement).style.left).toBe("25%");
  });
  it("the newest dot stands on the newest point, whatever their number", () => {
    draw([200, 250, 300]);
    expect((document.querySelector(".nj-week__dot") as HTMLElement).style.left).toBe("100%");
  });
  it("one point in all: the line is a dot and the dot stands on it", () => {
    draw([200]);
    expect(path("nj-week__line")).toMatch(/^M50 (\S+) L50 \1$/);
    expect((document.querySelector(".nj-week__dot") as HTMLElement).style.left).toBe("50%");
    expect(document.querySelector(".nj-week__lone")).toBeNull();
  });
  it("a mark is a dotted line with its words, above the floor, and the dot is hot below it", () => {
    draw([300, 80], { value: 100, text: "under 100 Mi the host is critical" });
    expect(document.querySelector(".nj-week__mark")).not.toBeNull();
    expect(screen.getByText("under 100 Mi the host is critical")).toBeInTheDocument();
    expect(document.querySelector(".nj-week__dot")).toHaveAttribute("data-tone", "hot");
  });
  it("is one tab stop whose arrow keys read it point by point and say each, and it is all in a table", async () => {
    draw([200, 300, 250]);
    const w = screen.getByRole("group", { name: "the week of a host" });
    expect(document.querySelectorAll("[tabindex]")).toHaveLength(1);
    await userEvent.tab();
    expect(w).toHaveFocus();
    expect(screen.getAllByText("point 2: 250").length).toBeGreaterThan(0);
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("status")).toHaveTextContent("point 1: 300");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("status")).toHaveTextContent("point 0: 200");
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("status")).toHaveTextContent("point 2: 250");
    await userEvent.tab();
    expect(screen.getByRole("status")).toHaveTextContent("");
    expect(screen.getByRole("table", { name: "the week" })).toBeInTheDocument();
  });
});
