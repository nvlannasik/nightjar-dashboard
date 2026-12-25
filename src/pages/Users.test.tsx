import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../api/queryClient";
import { PASSWORD_WORDS } from "../lib/passwordWords";
import { apiError, expectPlainTyping, json, meOf, mockApi, renderApp, user } from "../test/harness";
import type { User } from "../test/harness";

// The confirm button takes no press for 600 ms after its dialog opens: the clock of the tests is moved past that.
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-21T13:00:00Z")); });
afterEach(() => vi.useRealTimers());
const later = (ms = 700) => vi.setSystemTime(Date.now() + ms);

const alice = user({ last_login_at: "2026-12-21T01:00:00Z" });
const bob = user({ id: 2, username: "bob", display_name: "Bob", role: "developer", email: "bob@example.com" });
const tari = user({ id: 3, username: "tari", display_name: "Tari Long Name", role: "read_only", disabled: true, last_login_at: "2026-11-30T08:00:00Z" });
const guest = user({ id: 4, username: "guest", display_name: "", role: "read_only" });

const api = (items: User[] = [alice, bob, tari, guest], extra: Parameters<typeof mockApi>[0] = {}) =>
  mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /users": () => json(200, { items }), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }), ...extra });
const open = async () => { renderApp("/users"); await screen.findByRole("heading", { level: 1 }); };
const rowOf = (name: string) => screen.getByText(name).closest("tr")!;
const menuOf = async (name: string, item: string) => {
  await userEvent.click(screen.getByRole("button", { name: `Actions for ${name}` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
  return screen.findByRole("dialog");
};
const said = () => document.querySelector("p.nj-sr[role=status]");
const press = async (d: HTMLElement, name: string) => { later(); await userEvent.click(within(d).getByRole("button", { name })); };

describe("the list", () => {
  it("counts the people who can sign in, says what each role may do, and names each of them", async () => {
    api();
    await open();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Three people can sign in");
    expect(screen.getByText("A reader sees incidents, postmortems, digests, hosts, and what runs in the clusters. A developer also sees how the agent worked on an incident, its alert memory and conversations, its rules and playbooks, how its harness works, and the benchmark. An admin also approves fixes, sees who may do what, and manages accounts.")).toBeInTheDocument();
    expect(document.title).toBe("Users · Nightjar");
    expect(screen.getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["User", "Email", "Role", "Last signed in", "Actions"]);
    expect(screen.getByRole("button", { name: "Add a user" })).toBeInTheDocument();
  });
  it("a row: the name, 'you', 'active' or 'disabled', the display name when it differs, the email or none, the role in words, the last sign-in or Never", async () => {
    api();
    await open();
    expect(rowOf("alice")).toHaveTextContent("alice");
    expect(within(rowOf("alice")).getByText("Alice · you")).toBeInTheDocument();
    expect(within(rowOf("alice")).getByText("Admin")).toBeInTheDocument();
    expect(within(rowOf("bob")).getByText("Bob · active")).toBeInTheDocument();
    expect(within(rowOf("guest")).getByText("active")).toBeInTheDocument(); // no display name: nothing to add
    expect(within(rowOf("bob")).getByText("bob@example.com")).toBeInTheDocument();
    expect(within(rowOf("bob")).getByText("Developer")).toBeInTheDocument();
    expect(within(rowOf("bob")).getByText("Never")).toBeInTheDocument();
    expect(within(rowOf("tari")).getByText("Tari Long Name · disabled")).toBeInTheDocument();
    expect(rowOf("tari")).toHaveAttribute("data-off");
    expect(rowOf("alice")).not.toHaveAttribute("data-off");
    expect(within(rowOf("guest")).getByText("none")).toBeInTheDocument();
    expect(within(rowOf("guest")).getByText("Reader")).toBeInTheDocument();
    expect(within(rowOf("alice")).getByText("12h ago")).toBeInTheDocument();
  });
  it("one active account is one person, and none is nobody", async () => {
    api([alice]);
    await open();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("One person can sign in");
  });
  it("an API 403 renders Forbidden through the shared path", async () => {
    api([], { "GET /users": () => apiError(403, "forbidden", "forbidden") });
    renderApp("/users");
    expect(await screen.findByRole("heading", { level: 1, name: "Only admins can open Users." })).toBeInTheDocument();
  });
  it("a failed read says so and offers a retry, not an empty table", async () => {
    api([], { "GET /users": () => apiError(503, "unavailable", "down") });
    renderApp("/users");
    expect(await screen.findByRole("heading", { level: 1, name: "The users could not be read" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("the menu of a row", () => {
  it("offers the role, a password, signing out and disabling, named by the account", async () => {
    api();
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Actions for bob" }));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent)).toEqual(["Change the role", "New password", "Sign out everywhere", "Disable the account"]);
  });
  it("offers Enable instead of Disable on a disabled account", async () => {
    api();
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Actions for tari" }));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent)).toContain("Enable the account");
    expect(screen.queryByRole("menuitem", { name: "Disable the account" })).toBeNull();
  });
  it("your own row has no role and no disabling, and your password is the account page's", async () => {
    api();
    const router = renderApp("/users");
    await screen.findByRole("heading", { level: 1 });
    await userEvent.click(screen.getByRole("button", { name: "Actions for alice" }));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent)).toEqual(["Change your password", "Sign out everywhere"]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Change your password" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/account"));
  });
});

describe("adding a user", () => {
  it("proposes four listed words and two digits in a field that may be changed, and sends what is in it", async () => {
    const seen = api([alice], { "POST /users": () => json(201, user({ id: 9, username: "dewi" })) });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog", { name: "Add a user" });
    const field = within(d).getByLabelText("First password");
    const parts = (field as HTMLInputElement).value.split("-");
    expect(parts).toHaveLength(5);
    parts.slice(0, 4).forEach((w) => expect(PASSWORD_WORDS).toContain(w));
    expect(parts[4]).toMatch(/^\d\d$/);
    expect(field).toHaveAttribute("type", "text");
    expect(within(d).getByText("Give it to them yourself. It is not shown again.")).toBeInTheDocument();
    expectPlainTyping(within(d).getByLabelText("Username"));
    await userEvent.clear(field);
    await userEvent.type(field, "my own long password");
    await userEvent.type(within(d).getByLabelText("Username"), "dewi");
    await userEvent.type(within(d).getByLabelText(/Email/), "dewi@example.com");
    await userEvent.click(within(d).getByRole("radio", { name: "Developer" }));
    await press(d, "Add dewi");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(seen.find((s) => s.method === "POST")?.body).toEqual({ username: "dewi", email: "dewi@example.com", role: "developer", password: "my own long password" });
    expect(said()).toHaveTextContent("Added dewi.");
    // The password is never stored or put into an address.
    expect(location.href).not.toContain("password");
    expect(JSON.stringify({ ...localStorage })).not.toContain("my own");
    expect(JSON.stringify({ ...sessionStorage })).not.toContain("my own");
  });
  it("takes an optional display name after the username, and sends it only when it is not empty", async () => {
    const seen = api([alice], { "POST /users": () => json(201, user({ id: 9, username: "dewi" })) });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog");
    const labels = within(d).getAllByText(/^(Username|Display name|Email)/).map((l) => l.textContent);
    expect(labels).toEqual(["Username", "Display name (optional)", "Email (optional)"]);
    await userEvent.type(within(d).getByLabelText("Username"), "dewi");
    await userEvent.type(within(d).getByLabelText(/^Display name/), "  Dewi Lestari ");
    await press(d, "Add dewi");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(seen.find((s) => s.method === "POST")?.body).toMatchObject({ username: "dewi", display_name: "Dewi Lestari" });
  });
  it("the result stands under the bar while the table is scrolled", async () => {
    api([alice, bob], { "DELETE /users/2/sessions": () => new Response(null, { status: 204 }) });
    await open();
    const d = await menuOf("bob", "Sign out everywhere");
    await press(d, "Sign Bob out");
    await waitFor(() => expect(document.querySelector(".nj-panel")).toHaveTextContent("bob was signed out everywhere."));
    expect(document.querySelector(".nj-panel")).toHaveClass("nj-panel--sticky");
  });
  it("leaves nothing of the password behind: the mutation cache is empty once the dialog is closed", async () => {
    api([alice], { "POST /users": () => json(201, user({ id: 9, username: "dewi" })) });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog");
    await userEvent.type(within(d).getByLabelText("Username"), "dewi");
    await press(d, "Add dewi");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(queryClient.getMutationCache().getAll()).toHaveLength(0));
  });
  it("lists the three roles as cards with what each may do, Reader first", async () => {
    api([alice]);
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog");
    const radios = within(d).getAllByRole("radio");
    expect(radios.map((r) => r.getAttribute("aria-labelledby") && document.getElementById(r.getAttribute("aria-labelledby")!)?.textContent)).toEqual(["Reader", "Developer", "Admin"]);
    expect(radios[0]).toBeChecked();
    expect(within(d).getByText("Sees incidents, postmortems, digests, hosts, and what runs in the clusters.")).toBeInTheDocument();
    expect(within(d).getByText("Also sees how the agent worked on an incident, its alert memory and conversations, its rules and playbooks, how its harness works, and the benchmark.")).toBeInTheDocument();
    expect(within(d).getByText("Also approves fixes, sees who may do what, and manages users.")).toBeInTheDocument();
  });
  it("copies the password with a button, and says so", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    api([alice]);
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog");
    await userEvent.click(within(d).getByRole("button", { name: "Copy the password" }));
    expect(writeText).toHaveBeenCalledWith((within(d).getByLabelText("First password") as HTMLInputElement).value);
    expect(await within(d).findByText("Copied")).toBeInTheDocument();
  });
  it("a refused copy is shown to somebody who sees, too, not only said to a screen reader", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async () => { throw new Error("denied"); } } });
    api([alice]);
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog");
    await userEvent.click(within(d).getByRole("button", { name: "Copy the password" }));
    const said = await within(d).findByText("Could not copy. Select the text and copy it.");
    expect(said).not.toHaveClass("nj-sr");
  });
  it.each([
    ["username_taken", 409, "Username", "That username is already taken."],
    ["invalid_username", 422, "Username", "A username is 3–32 characters"],
    ["email_taken", 409, "Email", "That email address is already in use."],
    ["invalid_email", 422, "Email", "That email address is not valid."],
    ["weak_password", 422, "First password", "Use a password of 12 to 128 characters."],
  ])("%s stays beside the field it is about", async (code, status, label, words) => {
    api([alice], { "POST /users": () => apiError(status, code, "refused") });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog");
    await userEvent.type(within(d).getByLabelText("Username"), "dewi");
    await press(d, "Add dewi");
    const field = within(d).getByLabelText(new RegExp(`^${label}`));
    const alert = await within(d).findByRole("alert");
    expect(alert).toHaveTextContent(words);
    expect(field).toHaveAccessibleDescription(expect.stringContaining(words));
    expect(field).toBeInvalid();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it("sends nothing in the first 600 ms", async () => {
    const seen = api([alice], { "POST /users": () => json(201, user({ id: 9 })) });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog");
    await userEvent.type(within(d).getByLabelText("Username"), "dewi");
    vi.setSystemTime(Date.now() + 100);
    await userEvent.click(within(d).getByRole("button", { name: "Add dewi" }));
    expect(seen.filter((s) => s.method === "POST")).toHaveLength(0);
  });
});

describe("the role", () => {
  it("shows the three cards, starts on the present role, and sends the new one", async () => {
    const seen = api([alice, bob], { "PATCH /users/2": () => json(200, bob) });
    await open();
    const d = await menuOf("bob", "Change the role");
    expect(d).toHaveAccessibleName("Change the role of Bob");
    expect(within(d).getByRole("radio", { name: "Developer" })).toBeChecked();
    expect(within(d).getByRole("button", { name: "Change the role" })).toBeDisabled();
    await userEvent.click(within(d).getByRole("radio", { name: "Admin" }));
    await press(d, "Change the role");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(seen.find((s) => s.method === "PATCH")?.body).toEqual({ role: "admin" });
    expect(said()).toHaveTextContent("bob is now an admin.");
  });
  it("the last admin's refusal stands at the top of the dialog, in the API's words", async () => {
    api([alice, bob], { "PATCH /users/2": () => apiError(409, "last_admin", "at least one active admin must remain") });
    await open();
    const d = await menuOf("bob", "Change the role");
    await userEvent.click(within(d).getByRole("radio", { name: "Reader" }));
    await press(d, "Change the role");
    expect(await within(d).findByRole("alert")).toHaveTextContent("At least one active admin must remain.");
  });
});

describe("a new password", () => {
  it("proposes one, sends what is in the field, and says it is set", async () => {
    const seen = api([alice, bob], { "POST /users/2/password": () => new Response(null, { status: 204 }) });
    await open();
    const d = await menuOf("bob", "New password");
    const value = (within(d).getByLabelText("New password") as HTMLInputElement).value;
    expect(value.split("-")).toHaveLength(5);
    await press(d, "Set the password");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(seen.find((s) => s.method === "POST" && s.path === "/users/2/password")?.body).toEqual({ password: value });
    expect(said()).toHaveTextContent("New password set for bob.");
  });
  it("a weak one is refused beside the field", async () => {
    api([alice, bob], { "POST /users/2/password": () => apiError(422, "weak_password", "weak") });
    await open();
    const d = await menuOf("bob", "New password");
    await userEvent.clear(within(d).getByLabelText("New password"));
    await userEvent.type(within(d).getByLabelText("New password"), "short");
    await press(d, "Set the password");
    expect(await within(d).findByRole("alert")).toHaveTextContent("Use a password of 12 to 128 characters.");
  });
});

describe("disabling, enabling and signing out", () => {
  it("disabling asks first, in words, and Keep the account sends nothing", async () => {
    const seen = api();
    await open();
    const d = await menuOf("bob", "Disable the account");
    expect(d).toHaveAccessibleName("Sign Bob out and disable the account?");
    expect(d).toHaveAccessibleDescription("Bob cannot sign in until an admin enables the account again.");
    await userEvent.click(within(d).getByRole("button", { name: "Keep the account" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(seen.filter((s) => s.method === "PATCH")).toHaveLength(0);
  });
  it("Disable Bob sends it, and the refusal for the last admin stands in the dialog", async () => {
    const seen = api([alice, bob], { "PATCH /users/2": () => apiError(409, "last_admin", "at least one active admin must remain") });
    await open();
    const d = await menuOf("bob", "Disable the account");
    await press(d, "Disable Bob");
    expect(await within(d).findByRole("alert")).toHaveTextContent("At least one active admin must remain.");
    expect(seen.find((s) => s.method === "PATCH")?.body).toEqual({ disabled: true });
  });
  it("a press before 600 ms sends nothing, and a double press sends one", async () => {
    const seen = api([alice, bob], { "PATCH /users/2": () => json(200, { ...bob, disabled: true }) });
    await open();
    const d = await menuOf("bob", "Disable the account");
    await userEvent.click(within(d).getByRole("button", { name: "Disable Bob" }));
    expect(seen.filter((s) => s.method === "PATCH")).toHaveLength(0);
    later();
    const b = within(d).getByRole("button", { name: "Disable Bob" });
    await userEvent.dblClick(b);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(seen.filter((s) => s.method === "PATCH")).toHaveLength(1);
    expect(said()).toHaveTextContent("bob is disabled.");
  });
  it("enabling does not ask", async () => {
    const seen = api([alice, tari], { "PATCH /users/3": () => json(200, { ...tari, disabled: false }) });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Actions for tari" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Enable the account" }));
    await waitFor(() => expect(said()).toHaveTextContent("tari can sign in again."));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(seen.find((s) => s.method === "PATCH")?.body).toEqual({ disabled: false });
  });
  it("a refused enabling is said above the table", async () => {
    api([alice, tari], { "PATCH /users/3": () => apiError(500, "boom", "it broke") });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Actions for tari" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Enable the account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("It broke");
  });
  it("signing out everywhere asks, then sends", async () => {
    const seen = api([alice, bob], { "DELETE /users/2/sessions": () => new Response(null, { status: 204 }) });
    await open();
    const d = await menuOf("bob", "Sign out everywhere");
    expect(d).toHaveAccessibleName("Sign Bob out everywhere?");
    await press(d, "Sign Bob out");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(seen.filter((s) => s.method === "DELETE")).toHaveLength(1);
    expect(said()).toHaveTextContent("bob was signed out everywhere.");
  });
  it("the focus goes back to the row's own button when the dialog is gone", async () => {
    api([alice, bob], { "PATCH /users/2": () => json(200, bob) });
    await open();
    const d = await menuOf("bob", "Disable the account");
    await userEvent.click(within(d).getByRole("button", { name: "Keep the account" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Actions for bob" })).toHaveFocus());
  });
});

describe("the session", () => {
  it("a csrf 403 refetches me and does not show Forbidden", async () => {
    let token = "old";
    const seen = mockApi({
      "GET /auth/me": () => json(200, { ...meOf(), csrf_token: token }),
      "GET /users": () => json(200, { items: [alice, bob] }),
      "GET /incidents/open-count": () => json(200, { count: 0, capped: false }),
      "PATCH /users/2": () => { token = "new"; return apiError(403, "csrf", "csrf token mismatch"); },
    });
    await open();
    const d = await menuOf("bob", "Disable the account");
    await press(d, "Disable Bob");
    await waitFor(() => expect(seen.filter((s) => s.path === "/auth/me").length).toBe(2));
    expect(screen.queryByRole("heading", { level: 1, name: "Only admins can open Users." })).toBeNull();
    expect(await within(d).findByRole("alert")).toHaveTextContent("Your session changed. Try again.");
    await userEvent.click(within(d).getByRole("button", { name: "Disable Bob" }));
    await waitFor(() => expect(seen.filter((s) => s.method === "PATCH").at(-1)?.headers.get("X-CSRF-Token")).toBe("new"));
  });
});
