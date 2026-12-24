import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Menu, type MenuItem } from "./menu";

function setup(extra: Partial<Record<"role" | "pw" | "enable", () => void>> = {}) {
  const fns = { role: vi.fn(), pw: vi.fn(), disable: vi.fn(), enable: vi.fn(), ...extra };
  const items: MenuItem[] = [
    { label: "Change the role", icon: "users", onSelect: fns.role },
    { label: "New password", icon: "key", onSelect: fns.pw },
    "line",
    { label: "Disable the account", icon: "lock", onSelect: fns.disable },
    { label: "Enable the account", icon: "lock", onSelect: fns.enable, disabled: true },
  ];
  render(<><Menu label="More for bob" items={items} /><p>After</p></>);
  return fns;
}
const trigger = () => screen.getByRole("button", { name: "More for bob" });

describe("Menu", () => {
  it("is closed behind the more button, which carries the caller's name", () => {
    setup();
    expect(trigger()).toHaveClass("nj-iconbtn");
    expect(trigger()).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).toBeNull();
  });
  it("opens with Enter and shows the design's items, with a line between", async () => {
    setup();
    trigger().focus();
    await userEvent.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    expect(menu).toHaveClass("nj-menu");
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["Change the role", "New password", "Disable the account", "Enable the account"]);
    items.forEach((i) => expect(i).toHaveClass("nj-menu__item"));
    expect(items[0]!.querySelector("svg")).toHaveClass("nj-icon");
    expect(screen.getByRole("separator")).toHaveClass("nj-menu__line");
  });
  it("moves with the arrows and chooses with Enter, then closes", async () => {
    const f = setup();
    trigger().focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("menu");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(f.pw).toHaveBeenCalledTimes(1);
    expect(f.role).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });
  it("closes with Escape and hands the focus back to the button", async () => {
    setup();
    await userEvent.click(trigger());
    await screen.findByRole("menu");
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await vi.waitFor(() => expect(trigger()).toHaveFocus());
  });
  it("a disabled item can be reached, says it is disabled, and does nothing", async () => {
    const f = setup();
    await userEvent.click(trigger());
    await screen.findByRole("menu");
    const off = screen.getByRole("menuitem", { name: "Enable the account" });
    expect(off).toHaveAttribute("aria-disabled", "true");
    expect(off).toHaveAttribute("data-disabled");
    await userEvent.keyboard("{ArrowUp}");
    await vi.waitFor(() => expect(off).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    await userEvent.click(off);
    expect(f.enable).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });
});
