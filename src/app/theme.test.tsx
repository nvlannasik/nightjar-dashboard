import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { json, meOf, mockApi, renderApp } from "../test/harness";
import { readTheme } from "./theme";

describe("theme", () => {
  it("theme survives localStorage throwing", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(readTheme()).toBe("auto");
    mockApi({ "GET /auth/me": () => json(200, meOf()) });
    renderApp("/");
    await userEvent.click((await screen.findAllByRole("button", { name: "Dark" }))[0]!);
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });

  it("stores the choice and Auto clears it", async () => {
    mockApi({ "GET /auth/me": () => json(200, meOf()) });
    renderApp("/");
    await userEvent.click((await screen.findAllByRole("button", { name: "Light" }))[0]!);
    expect(localStorage.getItem("nj-theme")).toBe("light");
    await userEvent.click(screen.getAllByRole("button", { name: "Auto" })[0]!);
    expect(localStorage.getItem("nj-theme")).toBeNull();
    expect(document.documentElement).not.toHaveAttribute("data-theme");
  });
});
