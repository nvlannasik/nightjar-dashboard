import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

const table = (phone?: "stack" | "pairs" | "cards" | "scroll") =>
  render(
    <Table phone={phone}>
      <TableHeader><TableRow><TableHead>Name</TableHead></TableRow></TableHeader>
      <TableBody><TableRow><TableCell label="Name">x</TableCell></TableRow></TableBody>
    </Table>,
  ).container.querySelector("table")!;

it("declares its phone form, and stack is the default", () => {
  expect(table()).toHaveAttribute("data-stack");
  expect(table("stack")).toHaveAttribute("data-stack");
  expect(table("stack")).not.toHaveAttribute("data-pairs");
});
it("pairs is a stack with the caption beside the value", () => {
  expect(table("pairs")).toHaveAttribute("data-stack");
  expect(table("pairs")).toHaveAttribute("data-pairs");
});
it("cards is its own form and is not a stack", () => {
  expect(table("cards")).toHaveAttribute("data-cards");
  expect(table("cards")).not.toHaveAttribute("data-stack");
});
it("scroll opts out of all of them", () => {
  const t = table("scroll");
  for (const a of ["data-stack", "data-pairs", "data-cards"]) expect(t).not.toHaveAttribute(a);
});
it("keeps the whole ARIA chain, because the phone forms change display", () => {
  const t = table("cards");
  expect(t).toHaveAttribute("role", "table");
  expect(t.querySelector("thead")).toHaveAttribute("role", "rowgroup");
  expect(t.querySelector("td")).toHaveAttribute("role", "cell");
  expect(t.querySelector("td")).toHaveAttribute("data-label", "Name");
});
