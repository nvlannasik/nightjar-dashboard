import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { queryClient } from "../api/queryClient";
import { incidentRows, incidents } from "../test/fixtures";
import { json } from "../test/harness";
import { api, field, pageOf, rowLinks, withRows } from "../test/list";
import { readerInJakarta } from "../test/overview";

readerInJakarta();
const lit = () => [...rowLinks()].map((a, i) => (a.classList.contains("nj-changed") ? i : -1)).filter((i) => i >= 0);
const refetch = () => queryClient.refetchQueries({ queryKey: ["incidents"] });
const held = (i: number) => incidentRows.map((r, n) => (n === i ? { ...r, progress: { stage: "held" as const, until: null } } : r));

describe("a row that changed by itself", () => {
  it("the first answer marks nothing; a refetch that changes a row's words marks that row, once", async () => {
    let items = incidentRows;
    api(() => json(200, pageOf({ items })));
    await withRows("/incidents");
    expect(lit()).toEqual([]);
    items = held(2);
    await refetch();
    await waitFor(() => expect(lit()).toEqual([2]));
    // Another refetch with the same words does not take it away or add another one.
    await refetch();
    expect(lit()).toEqual([2]);
  });
  it("a row that is new on page 1 is marked", async () => {
    let items = incidentRows.slice(1);
    api(() => json(200, pageOf({ items })));
    await withRows("/incidents");
    items = incidentRows.slice(0, 9);
    await refetch();
    await waitFor(() => expect(lit()).toEqual([0]));
  });
  it("another page and a changed filter mark nothing", async () => {
    api((q) => json(200, pageOf({ items: q.get("namespace") === "shop" ? incidentRows.slice(3) : incidentRows.slice(0, 5 + Number(q.get("page")) % 3) })));
    await withRows("/incidents");
    await userEvent.click(screen.getByRole("link", { name: "Next page" }));
    await waitFor(() => expect(screen.getByText(/^Showing 11/)).toBeInTheDocument());
    expect(lit()).toEqual([]);
    await userEvent.type(field(), "shop");
    await userEvent.click(await screen.findByRole("option", { name: "Namespace is shop" }));
    await waitFor(() => expect(rowLinks()).toHaveLength(7));
    expect(lit()).toEqual([]);
  });
  it("it is only the stage that counts, not the clock ticking", async () => {
    api(() => json(200, incidents));
    await withRows("/incidents");
    await refetch();
    expect(lit()).toEqual([]);
  });
  it("the mark lasts the flash: a second change flashes again, and a row that moves to another group afterwards does not", async () => {
    let items = incidentRows;
    api(() => json(200, pageOf({ items })));
    await withRows("/incidents");
    items = held(2);
    await refetch();
    await waitFor(() => expect(lit()).toEqual([2]));
    await waitFor(() => expect(lit()).toEqual([]), { timeout: 4000 });
    items = incidentRows.map((r, n) => (n === 2 ? { ...r, progress: { stage: "not_held" as const, until: null } } : r));
    await refetch();
    await waitFor(() => expect(lit()).toEqual([2]));
    await waitFor(() => expect(lit()).toEqual([]), { timeout: 4000 });
    // It moves to the group of another day: it is drawn anew and is not lit for the old change.
    items = incidentRows.map((r, n) => (n === 2 ? { ...r, created_at: incidentRows[3]!.created_at, progress: { stage: "not_held" as const, until: null } } : r));
    await refetch();
    const sunday = () => screen.getByRole("heading", { level: 2, name: "Yesterday" }).closest("section")!;
    await waitFor(() => expect(within(sunday()).getByRole("link", { name: /Persistent volume/ })).toBeInTheDocument());
    expect(lit()).toEqual([]);
  });
});
