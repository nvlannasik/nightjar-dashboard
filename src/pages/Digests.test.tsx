import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../api/queryClient";
import { digests, NOW, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

const scrolled: (string | null)[] = [];
Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.id); };
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => { vi.useRealTimers(); scrolled.length = 0; delete (Element.prototype as { scrollTo?: unknown }).scrollTo; });

const api = (answer: () => Response = () => json(200, digests)) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /digests": answer,
    "GET /incidents/open-count": () => json(200, openCount),
  });
const SUMMARY = "2 hosts healthy, 1 needs a look · 1 alert firing · 3 investigations";
const open = async (path = "/digests") => {
  const router = renderApp(path);
  await screen.findByRole("navigation", { name: "Days" });
  return router;
};
const days = () => within(screen.getByRole("navigation", { name: "Days" }));
const h1 = () => screen.getByRole("heading", { level: 1 });

describe("an archive that is cut", () => {
  const many = (n: number) => ({ items: Array.from({ length: n }, (_, i) => ({ ...digests.items[0]!, day: new Date(Date.UTC(2026, 11, 22 - i)).toISOString().slice(0, 10) })) });
  it("says the latest 30 days when it holds exactly 30", async () => {
    api(() => json(200, many(30)));
    await open();
    expect(screen.getByText("The latest 30 days")).toBeInTheDocument();
  });
  it("does not at 29", async () => {
    api(() => json(200, many(29)));
    await open();
    expect(screen.getByText("29 days")).toBeInTheDocument();
    expect(screen.queryByText(/latest/i)).toBeNull();
  });
  it("a single day is singular", async () => {
    api(() => json(200, { items: digests.items.slice(0, 1) }));
    await open();
    expect(screen.getByText("1 day")).toBeInTheDocument();
  });
});

describe("the days", () => {
  it("lists each day by name with the first line of its summary, the newest marked", async () => {
    api();
    await open();
    expect(document.title).toBe("Digests · Nightjar");
    const links = days().getAllByRole<HTMLAnchorElement>("link");
    expect(links.map((a) => a.firstElementChild!.textContent)).toEqual(["Today", "Yesterday", "Sun 20 Dec"]);
    // a day shows the first two parts of its line; the whole line is the link's name
    expect(links[0]!.lastElementChild).toHaveTextContent(/^2 hosts healthy, 1 needs a look · 1 alert firing$/);
    expect(links[1]!.lastElementChild).toHaveTextContent(/^3 hosts healthy · nothing firing$/);
    expect(links[0]).toHaveAccessibleName(`Today, ${SUMMARY}`);
    expect(links[1]).toHaveAccessibleName("Yesterday, 3 hosts healthy · nothing firing · 1 investigation");
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual(["true", null, null]);
    expect(links.map((a) => new URL(a.href).hash)).toEqual(["#digest-2026-12-22", "#digest-2026-12-21", "#digest-2026-12-20"]);
    expect(days().queryByText(/\*/)).toBeNull();
  });
  it("a line with no separator is shown whole (the stylesheet cuts it), a line of one part too", async () => {
    api(() => json(200, { items: [{ day: "2026-12-22", text: "*T*\nall quiet since the night before last", posted_at: "2026-12-22T01:00:00Z" }] }));
    await open();
    expect(days().getByRole("link").lastElementChild).toHaveTextContent("all quiet since the night before last");
  });
  it("shows the newest day when no hash names one: its words as the lede, its summary as the headline", async () => {
    api();
    await open();
    expect(h1()).toHaveTextContent(SUMMARY);
    expect(screen.getByText("Tuesday, December 22. Counted from the record, no model was asked.")).toBeInTheDocument();
    expect(screen.queryByText(/Sun 20 Dec/, { selector: "h1" })).toBeNull();
  });
  it("a day with no summary line is headed 'The digest of ...'", async () => {
    api(() => json(200, { items: [{ day: "2026-12-22", text: "*Hosts*\n• `node-a` · fine", posted_at: "2026-12-22T01:00:00Z" }] }));
    await open();
    expect(h1()).toHaveTextContent("The digest of Tuesday, December 22");
    expect(days().getByRole("link")).not.toHaveTextContent("fine");
  });
  it("is a calendar day in every zone, west of UTC and east of it", async () => {
    const tz = process.env.TZ;
    try {
      for (const z of ["America/Los_Angeles", "Pacific/Kiritimati", "UTC"]) {
        process.env.TZ = z;
        api();
        document.body.innerHTML = "";
        await open();
        expect(screen.getByText("Tuesday, December 22. Counted from the record, no model was asked.")).toBeInTheDocument();
        expect(days().getAllByRole("link")[2]!.firstElementChild).toHaveTextContent("Sun 20 Dec");
      }
    } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
  });
  it("shows only one day: the sections of the shown one, a warning row with its mark and a word, a sub line", async () => {
    api();
    await open();
    const page = document.querySelector<HTMLElement>(".nj-page")!;
    expect(within(page).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Hosts", "Firing now", "Noisy this week", "Not read"]);
    expect(within(page).getByText("lowest available in 24 h · biggest mover · root disk")).toBeInTheDocument();
    const warn = page.querySelector(".nj-line:has(.nj-bad)")!;
    expect(warn).toHaveTextContent("⚠️ node-b");
    expect(warn.querySelector(".nj-bad")).toHaveTextContent("Warning");
    expect(page.querySelectorAll(".nj-bad")).toHaveLength(1);
    expect(page).toHaveTextContent("↳ the lowest point was at 04:10Z");
    expect(document.querySelector("details")).toBeNull();
  });
});

describe("going to a day", () => {
  it("a click is a navigation to its hash, so Back goes day by day", async () => {
    api();
    const router = await open();
    await userEvent.click(days().getByRole("link", { name: /Yesterday/ }));
    expect(router.state.location.hash).toBe("#digest-2026-12-21");
    expect(h1()).toHaveTextContent("3 hosts healthy · nothing firing · 1 investigation");
    expect(days().getByRole("link", { name: /Yesterday/ })).toHaveAttribute("aria-current", "true");
    expect(days().getByRole("link", { name: /Today/ })).not.toHaveAttribute("aria-current");
    await act(() => router.navigate(-1));
    expect(h1()).toHaveTextContent(SUMMARY);
  });
  it("says which day is shown when the day changes, not on arrival, and the focus stays on the link", async () => {
    api();
    await open();
    const status = () => screen.getAllByRole("status").map((e) => e.textContent).filter(Boolean);
    expect(status()).not.toContain("Showing Tuesday, December 22");
    const link = days().getByRole("link", { name: /Yesterday/ });
    await userEvent.click(link);
    expect(status()).toContain("Showing Monday, December 21");
    expect(document.activeElement).toBe(link);
  });
  it("a link to a day opens that day, and scrolls to it once the data is there", async () => {
    api();
    await open("/digests#digest-2026-12-20");
    expect(days().getByRole("link", { name: /Sun 20 Dec/ })).toHaveAttribute("aria-current", "true");
    expect(scrolled).toContain("digest-2026-12-20");
  });
  it("a hash that names no day, or no digest, shows the newest", async () => {
    api();
    await open("/digests#digest-1999-01-01");
    expect(days().getAllByRole("link")[0]).toHaveAttribute("aria-current", "true");
    expect(h1()).toHaveTextContent(SUMMARY);
  });
  it("scrolls the strip of the phone so that the day shown is seen", async () => {
    const scrollTo = vi.fn();
    Element.prototype.scrollTo = scrollTo;
    api();
    await open("/digests#digest-2026-12-20");
    expect(scrollTo).toHaveBeenCalled();
  });
});

describe("the states", () => {
  it("with no digest says when the first is posted, with none of one cluster's private settings", async () => {
    api(() => json(200, { items: [] }));
    renderApp("/digests");
    expect(await screen.findByRole("heading", { level: 1, name: "No digest yet" })).toBeInTheDocument();
    expect(screen.getByText(/The first one is posted to the alert channel at the time set for it\./)).toBeInTheDocument();
    expect(screen.getByText("@agent digest").tagName).toBe("CODE");
    expect(screen.queryByText(/DIGEST_TIME|Jakarta/)).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Days" })).toBeNull();
  });
  it("a failed read says so and is not 'No digest yet'", async () => {
    api(() => apiError(503, "unavailable", "down"));
    renderApp("/digests");
    expect(await screen.findByText("The daily digests could not be read")).toBeInTheDocument();
    expect(screen.queryByText("No digest yet")).toBeNull();
  });
});

describe("a refetch while the page is open", () => {
  const newer = { day: "2026-12-23", text: digests.items[0]!.text.replace("1 needs a look", "nothing needs a look"), posted_at: "2026-12-23T01:00:00Z" };
  it("a newer day arriving leaves the reader on the day they are reading", async () => {
    let items = digests.items;
    api(() => json(200, { items }));
    const router = await open();
    await userEvent.click(days().getByRole("link", { name: /Yesterday/ }));
    items = [newer, ...digests.items];
    await act(() => queryClient.invalidateQueries({ queryKey: ["digests"] }));
    await waitFor(() => expect(days().getAllByRole("link")).toHaveLength(4));
    expect(router.state.location.hash).toBe("#digest-2026-12-21");
    expect(days().getByRole("link", { name: /Yesterday/ })).toHaveAttribute("aria-current", "true");
    expect(days().getAllByRole("link")[0]).not.toHaveAttribute("aria-current");
  });
  it("with no hash the reader stays on the day they found, not the new newest", async () => {
    let items = digests.items;
    api(() => json(200, { items }));
    await open();
    items = [newer, ...digests.items];
    await act(() => queryClient.invalidateQueries({ queryKey: ["digests"] }));
    await waitFor(() => expect(days().getAllByRole("link")).toHaveLength(4));
    expect(h1()).toHaveTextContent(SUMMARY);
    expect(days().getAllByRole("link").map((a) => a.getAttribute("aria-current"))).toEqual([null, "true", null, null]);
  });
});
