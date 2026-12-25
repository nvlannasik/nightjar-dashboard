import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { json, meOf, mockApi, renderApp } from "../test/harness";

const at = async (role: "admin" | "developer" | "read_only") => {
  mockApi({ "GET /auth/me": () => json(200, meOf({ role })), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }) });
  renderApp("/more");
  await screen.findByRole("heading", { level: 1, name: "Everything else" });
};
const section = (name: string) => within(screen.getByRole("heading", { level: 2, name }).closest("section")!);
const links = (name: string) => section(name).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);

describe("More", () => {
  it("lists what has no tab, by group, for an admin, then the account and the way out", async () => {
    await at("admin");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Monitor", "Infrastructure", "Agent", "Admin", "You"]);
    expect(links("Monitor")).toEqual([["Postmortems", "/postmortems"], ["Digests", "/digests"]]);
    expect(links("Infrastructure")).toEqual([["Topology", "/topology"], ["Cluster", "/cluster"]]);
    expect(links("Agent")).toEqual([["Alert memory", "/memory"], ["Conversations", "/memory/threads"], ["Context", "/context"], ["Harness", "/harness"], ["Benchmark", "/bench"]]);
    expect(links("Admin")).toEqual([["People", "/people"], ["Users", "/users"]]);
    expect(links("You")).toEqual([["Aliceadmin", "/account"]]);
    expect(section("You").getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });
  it("a reader is not shown what they cannot open", async () => {
    await at("read_only");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Monitor", "Infrastructure", "You"]);
    expect(links("You")).toEqual([["Alicereader", "/account"]]);
  });
  it("a developer sees the agent's pages and not the admin's", async () => {
    await at("developer");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Monitor", "Infrastructure", "Agent", "You"]);
  });
  it("is an ordinary page: titled, and More is the tab that is current", async () => {
    await at("admin");
    expect(document.title).toBe("More · Nightjar");
    const tabs = within(screen.getByRole("navigation", { name: "Primary" }));
    expect(tabs.getByRole("link", { name: "More" })).toHaveAttribute("aria-current", "page");
  });
});
