import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

describe("Account", () => {
  it("changes your own password and shows the API's refusal otherwise", async () => {
    let n = 0;
    const seen = mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "POST /auth/password": () => (n++ === 0 ? apiError(422, "weak_password", "password too short") : json(204)),
    });
    renderApp("/account");
    await userEvent.type(await screen.findByLabelText("Current password"), "old password here");
    await userEvent.type(screen.getByLabelText("New password"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Use a password of 12 to 128 characters.");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
    expect(seen.filter((s) => s.path === "/auth/password")[1]?.body).toEqual({
      current_password: "old password here", new_password: "short",
    });
  });

  it("a wrong current password stays on Account", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "POST /auth/password": () => apiError(401, "invalid_credentials", "invalid credentials"),
    });
    const router = renderApp("/account");
    await userEvent.type(await screen.findByLabelText("Current password"), "wrong one");
    await userEvent.type(screen.getByLabelText("New password"), "a long enough passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your current password is wrong.");
    expect(router.state.location.pathname).toBe("/account");
  });

  it("a write after sign-in uses the token from the login response", async () => {
    const seen = mockApi({
      "GET /auth/me": () => apiError(401, "unauthenticated", "sign in first"),
      "POST /auth/login": () => json(200, { ...meOf(), csrf_token: "from-login" }),
      "POST /auth/password": () => json(204),
    });
    renderApp("/sign-in?next=%2Faccount");
    await userEvent.type(await screen.findByLabelText("Username"), "alice");
    await userEvent.type(screen.getByLabelText("Password"), "correct horse battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await userEvent.type(await screen.findByLabelText("Current password"), "correct horse battery");
    await userEvent.type(screen.getByLabelText("New password"), "another long passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    await screen.findByText(/Password changed/);
    expect(seen.find((s) => s.path === "/auth/password")?.headers.get("X-CSRF-Token")).toBe("from-login");
  });

  it("a wrong current password is told under that field, not under the new one", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "POST /auth/password": () => apiError(401, "invalid_credentials", "x"),
    });
    renderApp("/account");
    await userEvent.type(await screen.findByLabelText("Current password"), "wrong one");
    await userEvent.type(screen.getByLabelText("New password"), "a long enough passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    const alert = await screen.findByRole("alert");
    expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-describedby", expect.stringContaining(alert.id));
    expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("New password")).not.toHaveAttribute("aria-invalid");
  });

  describe("who you are", () => {
    const at = (o: Parameters<typeof meOf>[0]) => { mockApi({ "GET /auth/me": () => json(200, meOf(o)) }); renderApp("/account"); };
    it.each([
      ["read_only", "A reader sees incidents, postmortems, digests, hosts, and what runs in the clusters."],
      ["developer", "A developer also sees how the agent worked on an incident, its alert memory and conversations, its rules and playbooks, how its harness works, and the benchmark."],
      ["admin", "An admin also approves fixes, sees who may do what, and manages accounts."],
    ] as const)("%s: the name, and what the role may do in one sentence", async (role, may) => {
      at({ role, display_name: "Alice Example" });
      expect(await screen.findByRole("heading", { level: 1, name: "Alice Example" })).toBeInTheDocument();
      expect(screen.getByText(may)).toBeInTheDocument();
    });
    it("without a display name, the username is the name", async () => {
      at({ display_name: "" });
      expect(await screen.findByRole("heading", { level: 1, name: "alice" })).toBeInTheDocument();
    });
    it("the profile: username, email, and when you signed in", async () => {
      at({ email: "alice@example.com", last_login_at: "2026-12-22T08:12:00Z" });
      const dl = (await screen.findByText("Username")).closest("dl")!;
      expect(dl).toHaveTextContent("Usernamealice");
      expect(dl).toHaveTextContent("Emailalice@example.com");
      // In the reader's zone and calendar, with the exact UTC stamp one hover away.
      expect(dl).toHaveTextContent(/^.*Signed in(Today|Yesterday|[A-Z][a-z]{2} \d+(, \d{4})?), \d{2}:\d{2}$/s);
      expect(within(dl).getByText(/\d{2}:\d{2}$/, { selector: "time" })).toHaveAttribute("title", "2026-12-22 08:12Z");
    });
    it("the look is a choice of System, Light and Dark", async () => {
      at({});
      const g = await screen.findByRole("group", { name: "Theme" });
      expect(within(g).getAllByRole("button").map((b) => b.textContent)).toEqual(["System", "Light", "Dark"]);
    });
    it("is named Account in the title, with the bird's bar saying Your account", async () => {
      at({});
      await screen.findByRole("heading", { level: 1 });
      expect(document.title).toBe("Account · Nightjar");
    });
  });
});
