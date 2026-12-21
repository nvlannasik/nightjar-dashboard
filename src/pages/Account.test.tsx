import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

describe("Account", () => {
  it("changes your own password and shows the API's refusal otherwise", async () => {
    let n = 0;
    const seen = mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "POST /auth/password": () => (n++ === 0 ? apiError(422, "weak_password", "Use at least 12 characters.") : json(204)),
    });
    renderApp("/account");
    await userEvent.type(await screen.findByLabelText("Current password"), "old password here");
    await userEvent.type(screen.getByLabelText("New password"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Use at least 12 characters.");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
    expect(seen.filter((s) => s.path === "/auth/password")[1]?.body).toEqual({
      current_password: "old password here", new_password: "short",
    });
  });
});
