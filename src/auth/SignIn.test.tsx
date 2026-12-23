import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ME_KEY } from "../api/client";
import { queryClient } from "../api/queryClient";
import { apiError, expectPlainTyping, json, meOf, mockApi, renderApp } from "../test/harness";

async function signIn() {
  await userEvent.type(await screen.findByLabelText("Username"), "alice");
  await userEvent.type(screen.getByLabelText("Password"), "correct horse battery");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("sign-in", () => {
  it("returns to next after sign-in", async () => {
    mockApi({
      "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
      "POST /auth/login": () => json(200, meOf()),
    });
    // A Slack deep link while signed out: land on sign-in, then come back to the same path.
    const router = renderApp("/incidents/42?tab=rca");
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(router.state.location.search).toBe("?next=%2Fincidents%2F42%3Ftab%3Drca");
    await signIn();
    await waitFor(() => expect(router.state.location.pathname).toBe("/incidents/42"));
    expect(router.state.location.search).toBe("?tab=rca");
  });

  it("starts from an empty cache: the next user of this browser may have a lower role", async () => {
    mockApi({
      "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
      "POST /auth/login": () => json(200, meOf()),
    });
    renderApp("/sign-in");
    queryClient.setQueryData(["users"], [{ username: "someone-else" }]);
    await signIn();
    await waitFor(() => expect(queryClient.getQueryData(ME_KEY)).toBeDefined());
    expect(queryClient.getQueryData(["users"])).toBeUndefined();
  });

  it.each(["//evil.example", "https://evil.example", "/\\evil.example"])(
    "ignores an off-site next (%s)",
    async (next) => {
      mockApi({
        "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
        "POST /auth/login": () => json(200, meOf()),
      });
      const router = renderApp(`/sign-in?next=${encodeURIComponent(next)}`);
      await signIn();
      await waitFor(() => expect(router.state.location.pathname).toBe("/"));
      expect(router.state.location.search).toBe("");
    },
  );

  it("the username field takes what is typed", async () => {
    mockApi({ "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first") });
    renderApp("/sign-in");
    expectPlainTyping(await screen.findByLabelText("Username"));
  });

  it("a gateway error page says the agent is not reachable", async () => {
    mockApi({
      "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
      "POST /auth/login": () => new Response("<html>502 Bad Gateway</html>", { status: 502, headers: { "content-type": "text/html" } }),
    });
    renderApp("/sign-in");
    await signIn();
    expect(await screen.findByRole("alert")).toHaveTextContent("The agent is not reachable right now. Try again in a minute.");
  });

  it("shows Retry-After when throttled", async () => {
    mockApi({
      "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
      "POST /auth/login": () => apiError(429, "throttled", "slow down", { "Retry-After": "7" }),
    });
    renderApp("/sign-in");
    await signIn();
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts, try again in 7 s");
  });

  it("shows the API message for a bad login", async () => {
    mockApi({
      "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
      "POST /auth/login": () => apiError(401, "invalid_credentials", "invalid username or password"),
    });
    const router = renderApp("/sign-in");
    await signIn();
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong username or password.");
    expect(router.state.location.pathname).toBe("/sign-in");
  });
});
