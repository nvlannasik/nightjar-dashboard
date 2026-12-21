import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { apiError, json, meOf, mockApi, renderApp, user } from "../test/harness";

describe("Users", () => {
  it("lists users with state as a dot and a word", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /users": () => json(200, { items: [user(), user({ id: 2, username: "bob", role: "developer", disabled: true })] }),
    });
    renderApp("/users");
    const row = (await screen.findByText("bob")).closest("tr")!;
    expect(within(row).getByText("Disabled")).toBeInTheDocument();
    expect(within(row).getByText("developer", { selector: "span" })).toBeInTheDocument();
    expect(within(row).getByText("Never")).toBeInTheDocument();
  });

  it("Users shows the last-admin refusal", async () => {
    const seen = mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /users": () => json(200, { items: [user()] }),
      "PATCH /users/1": () => apiError(409, "last_admin", "At least one active admin must remain."),
    });
    renderApp("/users");
    const row = (await screen.findByText("alice")).closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "Disable" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("At least one active admin must remain.");
    expect(seen.find((s) => s.method === "PATCH")?.body).toEqual({ disabled: true });
  });

  it("creates a user from the dialog", async () => {
    const seen = mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /users": () => json(200, { items: [user()] }),
      "POST /users": () => json(201, user({ id: 3, username: "carol" })),
    });
    renderApp("/users");
    await userEvent.click(await screen.findByRole("button", { name: "Create user" }));
    const dlg = await screen.findByRole("dialog");
    await userEvent.type(within(dlg).getByLabelText("Username"), "carol");
    await userEvent.type(within(dlg).getByLabelText("Password"), "a long enough passphrase");
    await userEvent.click(within(dlg).getByRole("button", { name: "Create" }));
    await screen.findByText("User created.");
    expect(seen.find((s) => s.method === "POST")?.body).toMatchObject({ username: "carol", role: "read_only" });
  });
});
