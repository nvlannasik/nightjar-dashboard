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

  it("keeps no mutation after it: nothing that carried the password stays in the cache", async () => {
    mockApi({
      "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
      "POST /auth/login": () => json(200, meOf()),
    });
    renderApp("/sign-in");
    await signIn();
    await waitFor(() => expect(queryClient.getQueryData(ME_KEY)).toBeDefined());
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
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

  const out = (code: number, name: string, headers = {}) => mockApi({
    "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
    "POST /auth/login": () => apiError(code, name, "x", headers),
  });

  it("a wrong name or password is told under the password, as an alert, and marks both fields; the name stays", async () => {
    out(401, "invalid_credentials");
    renderApp("/sign-in");
    await signIn();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Wrong username or password.");
    const pw = screen.getByLabelText("Password");
    expect(pw).toHaveAttribute("aria-describedby", alert.id);
    expect(pw).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Username")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Username")).toHaveValue("alice");
    expect(pw).toHaveFocus();
  });
  it("being throttled is not a fault in either field", async () => {
    out(429, "throttled", { "Retry-After": "7" });
    renderApp("/sign-in");
    await signIn();
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Password")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Username")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Username")).toHaveValue("alice");
  });
  it("a second try clears the first one's words and marks", async () => {
    let n = 0;
    mockApi({
      "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
      "POST /auth/login": () => (n++ === 0 ? apiError(401, "invalid_credentials", "x") : new Promise<Response>(() => {})),
    });
    renderApp("/sign-in");
    await signIn();
    await screen.findByRole("alert");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByLabelText("Username")).not.toHaveAttribute("aria-invalid");
  });
  it("is a page of its own: the name, a main landmark, no sidebar, and a line for who has no account", async () => {
    out(401, "invalid_credentials");
    renderApp("/sign-in");
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(screen.getByRole("main")).toHaveClass("nj-gate");
    expect(document.querySelector(".nj-rail")).toBeNull();
    expect(screen.getByText("No account, or a lost password? Ask an admin.")).toBeInTheDocument();
    expect(document.title).toBe("Sign in · Nightjar");
  });
});
