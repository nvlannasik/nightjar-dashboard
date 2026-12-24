import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { apiError, expectPlainTyping, json, meOf, mockApi, renderApp, user } from "../test/harness";

describe("Users", () => {
  it("lists users with state as a dot and a word", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /users": () => json(200, { items: [user(), user({ id: 2, username: "bob", role: "developer", disabled: true })] }),
    });
    renderApp("/users");
    const row = (await screen.findByText("bob")).closest("tr")!;
    expect(within(row).getByText("Disabled")).toBeInTheDocument();
    expect(within(row).getByLabelText("Role for bob")).toHaveValue("developer");
    expect(within(row).getByText("Never")).toBeInTheDocument();
  });

  it("Users shows the last-admin refusal", async () => {
    const seen = mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /users": () => json(200, { items: [user()] }),
      "PATCH /users/1": () => apiError(409, "last_admin", "at least one active admin must remain"),
    });
    renderApp("/users");
    const row = (await screen.findByText("alice")).closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "Disable alice" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("At least one active admin must remain.");
    expect(seen.find((s) => s.method === "PATCH")?.body).toEqual({ disabled: true });
  });

  it("an API 403 renders Forbidden through the shared path", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /users": () => apiError(403, "forbidden", "forbidden"),
    });
    renderApp("/users");
    expect(await screen.findByRole("heading", { level: 1, name: "Only admins can open Users." })).toBeInTheDocument();
  });

  it("a csrf 403 refetches me and does not show Forbidden", async () => {
    let token = "old";
    const seen = mockApi({
      "GET /auth/me": () => json(200, { ...meOf(), csrf_token: token }),
      "GET /users": () => json(200, { items: [user()] }),
      "PATCH /users/1": () => { token = "new"; return apiError(403, "csrf", "csrf token mismatch"); },
    });
    renderApp("/users");
    await userEvent.click(await screen.findByRole("button", { name: "Disable alice" }));
    await waitFor(() => expect(seen.filter((s) => s.path === "/auth/me").length).toBe(2));
    expect(screen.queryByRole("heading", { level: 1, name: "Only admins can open Users." })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Disable alice" }));
    await waitFor(() => expect(seen.filter((s) => s.method === "PATCH").at(-1)?.headers.get("X-CSRF-Token")).toBe("new"));
  });

  it("creates a user from the dialog", async () => {
    const seen = mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /users": () => json(200, { items: [user()] }),
      "POST /users": () => json(201, user({ id: 3, username: "carol" })),
    });
    renderApp("/users");
    const styles = document.querySelectorAll("style").length;
    await userEvent.click(await screen.findByRole("button", { name: "Create user" }));
    const dlg = await screen.findByRole("dialog");
    // Native modal, and nothing injected: no <style> element is added by the dialog (ruling R13).
    expect(document.querySelector("dialog[open]")).toBe(dlg);
    expect(document.querySelectorAll("style").length).toBe(styles);
    expectPlainTyping(within(dlg).getByLabelText("Username"));
    await userEvent.type(within(dlg).getByLabelText("Username"), "carol");
    await userEvent.type(within(dlg).getByLabelText("Password"), "a long enough passphrase");
    await userEvent.click(within(dlg).getByRole("button", { name: "Create" }));
    await screen.findByText("User created.");
    expect(seen.find((s) => s.method === "POST")?.body).toMatchObject({ username: "carol", role: "read_only" });
  });

  it("a press that starts in the dialog and ends on the backdrop does not close it", async () => {
    mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /users": () => json(200, { items: [user()] }) });
    renderApp("/users");
    await userEvent.click(await screen.findByRole("button", { name: "Create user" }));
    const dlg = await screen.findByRole("dialog");
    await userEvent.type(within(dlg).getByLabelText("Username"), "half-typed");
    // Drag out of the card: mousedown inside, click lands on the <dialog> element (the backdrop).
    fireEvent.mouseDown(within(dlg).getByLabelText("Username"));
    fireEvent.click(dlg);
    expect(dlg).toHaveAttribute("open");
    expect(within(dlg).getByLabelText("Username")).toHaveValue("half-typed");
    // A press that starts on the backdrop does close it.
    fireEvent.mouseDown(dlg);
    fireEvent.click(dlg);
    expect(dlg).not.toHaveAttribute("open");
  });

  it("row actions are named with the label first and the user after", async () => {
    mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /users": () => json(200, { items: [user({ id: 2, username: "bob" })] }) });
    renderApp("/users");
    expect(await screen.findByRole("button", { name: "Sign out everywhere: bob" })).toBeInTheDocument();
  });
});
