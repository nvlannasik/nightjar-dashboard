import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { Fleet, FleetLegend, type Standing } from "./fleet";

const h = (o: Partial<Standing> = {}): Standing => ({ key: "a", name: "node-a", to: "/nodes/h/node-a", used: 2, total: 5, hot: false, unread: false, muted: false, left: "412 Mi left", ...o });
const draw = (hosts: Standing[]) => render(<MemoryRouter><Fleet hosts={hosts} /></MemoryRouter>);
const units = (i: number) => [...document.querySelectorAll(".nj-stand > span")[i]!.children].map((u) => u.getAttribute("data-unit"));

describe("the fleet", () => {
  it("stands each host as its blocks, used first and free above them, and the whole drawing is for the eye", () => {
    draw([h()]);
    expect(units(0)).toEqual(["used", "used", "free", "free", "free"]);
    expect(document.querySelector(".nj-stand")).toHaveAttribute("aria-hidden", "true");
    expect(document.querySelector(".nj-branch")).toHaveAttribute("aria-hidden", "true");
  });
  it("a host that is hot is hot in every block; one that sent nothing is a hatched stub, not an empty stand", () => {
    draw([h({ hot: true }), h({ key: "b", unread: true, total: 0, left: "no report" })]);
    expect(units(0)).toEqual(Array(5).fill("hot"));
    expect(units(1)).toEqual(Array(4).fill("unread"));
    expect(document.querySelectorAll(".nj-stand > span")[1]).toHaveAttribute("data-off");
    expect(document.querySelectorAll(".nj-names li")[1]).toHaveAttribute("data-tone", "unread");
  });
  it("a thing given its own units is drawn as they are, in the order given", () => {
    draw([{ key: "w", name: "orders-api", to: "#w", units: ["used", "hot", "free"], hot: true, unread: false, muted: false, left: "1 of 2" }]);
    expect(units(0)).toEqual(["used", "hot", "free"]);
    expect(document.querySelector(".nj-names li")).toHaveAttribute("data-tone", "hot");
  });
  it("names the host and what is left, as a link to it; the count of hosts sets the columns", () => {
    draw([h(), h({ key: "b", name: "node-b" })]);
    expect(screen.getByRole("link", { name: "node-a, 412 Mi left" })).toHaveAttribute("href", "/nodes/h/node-a");
    expect(screen.getByRole("list")).toHaveTextContent("node-a412 Mi leftnode-b412 Mi left");
    expect((document.querySelector(".nj-fleet > div") as HTMLElement).style.getPropertyValue("--n")).toBe("2");
    expect(document.querySelector("b")).toHaveAttribute("translate", "no");
  });
  it("the legend says what a block is", () => {
    render(<FleetLegend block="512 Mi" />);
    expect(screen.getByText("in use, one block is 512 Mi")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(["in use, one block is 512 Mi", "almost full", "free", "no report"]);
  });
});
