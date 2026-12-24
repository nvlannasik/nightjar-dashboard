import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { json, meOf, mockApi, renderApp } from "../test/harness";
import { readTheme, setTheme } from "./theme";

const account = async () => {
  mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }) });
  renderApp("/account");
  return screen.findByRole("group", { name: "Theme" });
};

describe("theme", () => {
  it("survives localStorage throwing", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(readTheme()).toBe("auto");
    await account();
    await userEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });

  it("stores the choice, and System clears it", async () => {
    await account();
    await userEvent.click(screen.getByRole("button", { name: "Light" }));
    expect(localStorage.getItem("nj-theme")).toBe("light");
    expect(screen.getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "System" }));
    expect(localStorage.getItem("nj-theme")).toBeNull();
    expect(document.documentElement).not.toHaveAttribute("data-theme");
    expect(screen.getByRole("button", { name: "System" })).toHaveAttribute("aria-pressed", "true");
  });

  it("a change made elsewhere (the finder) shows on the page that is open", async () => {
    await account();
    expect(screen.getByRole("button", { name: "System" })).toHaveAttribute("aria-pressed", "true");
    act(() => setTheme("dark"));
    expect(screen.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
    act(() => setTheme("auto"));
  });

  it("the phone's bar is the night in both schemes: one theme-color, with no scheme in it", () => {
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(html.match(/<meta name="theme-color"[^>]*>/g)).toEqual(['<meta name="theme-color" content="#0e1526" />']);
  });
});
