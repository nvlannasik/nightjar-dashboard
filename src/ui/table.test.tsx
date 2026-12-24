import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "./table";

const table = (props = {}) =>
  render(
    <Table label="Users" {...props}>
      <TableHeader><TableRow>
        <TableHead>User</TableHead><TableHead num>Count</TableHead><TableHead act><span className="nj-sr">Actions</span></TableHead>
      </TableRow></TableHeader>
      <TableBody><TableRow>
        <TableRowHead>alice</TableRowHead><TableCell label="Count" num>3</TableCell><TableCell label="Actions" act>x</TableCell>
      </TableRow></TableBody>
    </Table>,
  );

it("is a table with a name inside a scroller, and the class of each kind of cell", () => {
  const { container } = table();
  expect(container.firstElementChild).toHaveClass("nj-scroll");
  const t = screen.getByRole("table", { name: "Users" });
  expect(t).toHaveClass("nj-table");
  expect(t).not.toHaveClass("nj-table--fixed");
  expect(screen.getByRole("columnheader", { name: "Count" })).toHaveClass("nj-num");
  const act = screen.getByRole("cell", { name: "x" });
  expect(act).toHaveClass("nj-table__act", "nj-num");
  expect(act).toHaveAttribute("data-label", "Actions");
  expect(screen.getByRole("cell", { name: "3" })).toHaveClass("nj-num");
  expect(screen.getByRole("columnheader", { name: "User" })).toHaveAttribute("scope", "col");
});

it("the first cell of a row is its head, the phone puts it on top", () => {
  table();
  const h = screen.getByRole("rowheader", { name: "alice" });
  expect(h.tagName).toBe("TH");
  expect(h).toHaveAttribute("scope", "row");
});

it("declares every role, because the phone changes display and the browser drops the implicit ones", () => {
  const { container } = table();
  expect(container.querySelector("table")).toHaveAttribute("role", "table");
  expect([...container.querySelectorAll("thead, tbody")].map((e) => e.getAttribute("role"))).toEqual(["rowgroup", "rowgroup"]);
  expect([...container.querySelectorAll("tr")].map((e) => e.getAttribute("role"))).toEqual(["row", "row"]);
});

it("can be fixed, with the width of each column", () => {
  const { container } = table({ fixed: true, widths: ["40%", "20%", "40px"] });
  expect(screen.getByRole("table")).toHaveClass("nj-table--fixed");
  expect([...container.querySelectorAll("col")].map((c) => c.style.width)).toEqual(["40%", "20%", "40px"]);
});
