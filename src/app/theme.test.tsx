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

  it("theme-color follows the chosen theme and Auto restores the scheme metas", async () => {
    document.head.insertAdjacentHTML("beforeend",
      '<meta name="theme-color" content="#f3f4f8" media="(prefers-color-scheme: light)">' +
      '<meta name="theme-color" content="#0c0e1a" media="(prefers-color-scheme: dark)">');
    const metas = () => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    mockApi({ "GET /auth/me": () => json(200, meOf()) });
    renderApp("/");
    await userEvent.click((await screen.findAllByRole("button", { name: "Dark" }))[0]!);
    expect(metas().map((m) => [m.content, m.getAttribute("media")])).toEqual([["#0c0e1a", null], ["#0c0e1a", null]]);
    await userEvent.click(screen.getAllByRole("button", { name: "Auto" })[0]!);
    expect(metas().map((m) => [m.content, m.media])).toEqual([
      ["#f3f4f8", "(prefers-color-scheme: light)"], ["#0c0e1a", "(prefers-color-scheme: dark)"]]);
    metas().forEach((m) => m.remove());
  });
});
