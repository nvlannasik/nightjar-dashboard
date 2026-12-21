import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
