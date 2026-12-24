import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Seg, SegButtons } from "./seg";

describe("Seg", () => {
  const items = [
    { label: "Open", to: "/incidents?state=open", current: true, count: "3" },
    { label: "Resolved", to: "/incidents?state=resolved", current: false },
  ];
  it("is a named group of links, the current one marked aria-current, a count behind its label and muted", () => {
    render(<MemoryRouter><Seg label="State" items={items} /></MemoryRouter>);
    const g = screen.getByRole("group", { name: "State" });
    expect(g).toHaveClass("nj-seg");
    const open = screen.getByRole("link", { name: "Open 3" });
    expect(open).toHaveAttribute("aria-current", "true");
    expect(open).toHaveAttribute("href", "/incidents?state=open");
    expect(open.querySelector(".nj-muted")).toHaveTextContent("3");
    const other = screen.getByRole("link", { name: "Resolved" });
    expect(other).not.toHaveAttribute("aria-current");
    expect(other).not.toHaveAttribute("aria-pressed");
    expect(other.querySelector(".nj-muted")).toBeNull();
  });
});

describe("SegButtons", () => {
  const options = [{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }] as const;
  it("is a named group of buttons, the chosen one aria-pressed, and choosing calls back with the value", async () => {
    const onChange = vi.fn();
    render(<SegButtons label="Theme" value="system" options={[...options]} onChange={onChange} />);
    expect(screen.getByRole("group", { name: "Theme" })).toHaveClass("nj-seg");
    expect(screen.getByRole("button", { name: "System" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Dark" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: "Dark" })).toHaveAttribute("type", "button");
    await userEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(onChange).toHaveBeenCalledWith("dark");
  });
});
