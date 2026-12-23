import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import { incidentRows } from "../../test/fixtures";
import { IncidentTable } from "./IncidentTable";

const show = (props: Partial<React.ComponentProps<typeof IncidentTable>> = {}) =>
  render(<MemoryRouter><IncidentTable rows={incidentRows.slice(0, 2)} now={new Date("2026-12-22T09:00:00Z")} empty={<p>none</p>} {...props} /></MemoryRouter>);

it("declares the cards phone form and names every cell the form places by name", () => {
  const { container } = show();
  expect(container.querySelector("table")).toHaveAttribute("data-cards");
  const cells = [...container.querySelectorAll("tbody tr")[0]!.children].map((c) => c.className.split(" ")[0]);
  expect(cells).toEqual(["when", "primary", "ns", "sev", "status"]);
});
it("a Cluster column is there only when asked, after the alert", () => {
  show();
  expect(screen.queryByRole("columnheader", { name: "Cluster" })).toBeNull();
  cleanup();
  show({ showCluster: true });
  expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["When", "Alert", "Cluster", "Namespace", "Severity", "State"]);
  expect(screen.getAllByRole("cell", { name: "dev" })).toHaveLength(2);
});
it("no namespace, severity or summary is a dash, not a crash", () => {
  show({ rows: [{ ...incidentRows[0]!, namespace: null, severity: null, root_cause: null }] });
  expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(2);
});
it("no rows shows what stands in for the table", () => {
  show({ rows: [] });
  expect(screen.getByText("none")).toBeInTheDocument();
  expect(screen.queryByRole("table")).toBeNull();
});
