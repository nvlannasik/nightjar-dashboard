import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

describe("session handling", () => {
  it("a 401 sends you to sign-in with next", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /users": () => apiError(401, "unauthenticated", "Session ended"),
    });
    const router = renderApp("/users");
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(router.state.location.search).toBe("?next=%2Fusers");
  });
});

describe("when /auth/me fails", () => {
  it("a 5xx shows Cannot reach the agent with a retry, not sign-in", async () => {
    let up = false;
    mockApi({ "GET /auth/me": () => (up ? json(200, meOf()) : apiError(503, "unavailable", "down")) });
    const router = renderApp("/");
    expect(await screen.findByRole("heading", { name: "Cannot reach the agent" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    up = true;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeInTheDocument();
  });
  it("a network failure is the same", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Cannot reach the agent" })).toBeInTheDocument();
  });
});
