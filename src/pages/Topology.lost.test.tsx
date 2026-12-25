import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { json, meOf, mockApi, renderApp } from "../test/harness";
import { topology } from "../test/topology";

// The file that holds the map does not come.
vi.mock("../maps/TopologyMap", () => { throw new Error("Failed to fetch dynamically imported module"); });

describe("the page without its map", () => {
  it("is whole, and from 960px the list is open when the map did not come: the headline, every table and one sentence where the map would be", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("960"), media: q, addEventListener() {}, removeEventListener() {} }));
    mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /topology": () => json(200, topology), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }) });
    renderApp("/topology");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The map could not be loaded. What it shows is listed below.");
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The agent depends on seven things. One is not set up.");
    // everything the map would have shown is in the list, and choosing from it still fills the pane
    const list = screen.getByRole("heading", { level: 2, name: "Everything on the map" }).closest("section")!;
    expect(within(list).getAllByRole("link")).toHaveLength(13);
    expect(screen.getByRole("button", { name: /Kubernetes/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: /as a list/ })).toBeNull();
    expect(document.getElementById("map-list")).toBeVisible();
    await waitFor(() => expect(screen.getByRole("complementary")).toHaveTextContent("devops-mcp-server"));
  });
});
