import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Tip } from "./tip";

const ui = () => (
  <Tip content={<><b>Dec 9: 14 incidents</b>9 critical, 4 warning, 1 lower</>}>
    <a href="#d">Dec 9</a>
  </Tip>
);

describe("Tip", () => {
  it("adds nothing around its child and shows nothing at rest", () => {
    const { container } = render(ui());
    expect(container.children).toHaveLength(1);
    expect(container.firstElementChild).toBe(screen.getByRole("link", { name: "Dec 9" }));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
  it("shows on focus at once, in the design's class, and describes the element", async () => {
    render(ui());
    await userEvent.tab();
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveClass("nj-tip");
    expect(tip.querySelector("b")).toHaveTextContent("Dec 9: 14 incidents");
    expect(screen.getByRole("link")).toHaveAccessibleDescription("Dec 9: 14 incidents9 critical, 4 warning, 1 lower");
  });
  it("hides with Escape", async () => {
    render(ui());
    await userEvent.tab();
    await screen.findByRole("tooltip");
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });
  it("shows on hover only after a short wait", async () => {
    render(ui());
    await userEvent.hover(screen.getByRole("link"));
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();
    await userEvent.unhover(screen.getByRole("link"));
    await vi.waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });
  it("keeps the child's own description, and ties the tip only while it shows", async () => {
    render(<Tip content="Dec 22, 07:55:04 UTC"><button aria-describedby="own">12m</button></Tip>);
    const b = screen.getByRole("button");
    expect(b).toHaveAttribute("aria-describedby", "own");
    await userEvent.tab();
    const tip = await screen.findByRole("tooltip");
    expect(b.getAttribute("aria-describedby")).toBe(`own ${tip.id}`);
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(b).toHaveAttribute("aria-describedby", "own"));
  });
});
