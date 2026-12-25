import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { json, meOf, mockApi, renderApp } from "../test/harness";

describe("roles", () => {
  it("read_only does not see Admin in the rail and gets Forbidden on /users", async () => {
    const seen = mockApi({ "GET /auth/me": () => json(200, meOf({ role: "read_only" })) });
    renderApp("/users");
    expect(await screen.findByRole("heading", { level: 1, name: "Only admins can open Users." })).toBeInTheDocument();
    expect(screen.getByText("You are signed in as a reader. An admin can change your role.")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Overview" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
    expect(screen.queryByText("Admin")).toBeNull();
    expect(screen.queryByText("Agent")).toBeNull();
    // The page was never asked to load its data.
    expect(seen.some((s) => s.path === "/users")).toBe(false);
  });

  it("admin sees Admin and Users and the Agent group; a reader sees neither", async () => {
    mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /users": () => json(200, { items: [] }) });
    renderApp("/");
    expect(await screen.findByRole("link", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Agent")).toBeInTheDocument();
  });
});
