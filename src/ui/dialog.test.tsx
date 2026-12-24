import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { Input } from "./field";

function Host({ children, onChange = () => {} }: { children?: ReactNode; onChange?: (o: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Add a user</Button>
      <p>Behind</p>
      <Dialog open={open} onOpenChange={(o) => { onChange(o); setOpen(o); }} title="Add a user" lede="They get a first password.">
        {children}
      </Dialog>
    </>
  );
}
const Fields = () => <><Input aria-label="Username" /><Input aria-label="Email" /><Button>Cancel</Button></>;

describe("Dialog", () => {
  it("is a modal dialog named by its title and described by its lede, in the design's classes", async () => {
    render(<Host><Fields /></Host>);
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog", { name: "Add a user" });
    expect(d).toHaveClass("nj-dialog");
    expect(d).toHaveAccessibleDescription("They get a first password.");
    expect(screen.getByRole("heading", { name: "Add a user", level: 2 })).toBeInTheDocument();
    expect(document.querySelector(".nj-scrim")).not.toBeNull();
  });
  it("starts on the first field", async () => {
    render(<Host><Fields /></Host>);
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    await screen.findByRole("dialog");
    await vi.waitFor(() => expect(screen.getByLabelText("Username")).toHaveFocus());
  });
  it("starts on the sheet itself when it has no field", async () => {
    render(<Host><Button>Cancel</Button></Host>);
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog");
    await vi.waitFor(() => expect(d).toHaveFocus());
  });
  it("closes with Escape and gives the focus back to what opened it", async () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange}><Fields /></Host>);
    const opener = screen.getByRole("button", { name: "Add a user" });
    await userEvent.click(opener);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    expect(onChange).toHaveBeenLastCalledWith(false);
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await vi.waitFor(() => expect(opener).toHaveFocus());
  });
  it("closes with a press outside, on the scrim", async () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange}><Fields /></Host>);
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    await screen.findByRole("dialog");
    await userEvent.click(document.querySelector(".nj-scrim")!);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
  it("does not close when a press starts inside and ends outside (selecting text)", async () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange}><Fields /></Host>);
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    const d = await screen.findByRole("dialog");
    onChange.mockClear();
    const scrim = document.querySelector(".nj-scrim")!;
    fireEvent.pointerDown(d, { pointerId: 1 }); fireEvent.mouseDown(d);
    fireEvent.pointerUp(scrim, { pointerId: 1 }); fireEvent.mouseUp(scrim);
    fireEvent.click(scrim);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it("locks the page's scroll while it is open", async () => {
    render(<Host><Fields /></Host>);
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    await screen.findByRole("dialog");
    expect(getComputedStyle(document.documentElement).overflow + getComputedStyle(document.body).overflow).toContain("hidden");
  });
  it("makes what is behind it unreachable to a screen reader", async () => {
    render(<Host><Fields /></Host>);
    await userEvent.click(screen.getByRole("button", { name: "Add a user" }));
    await screen.findByRole("dialog");
    expect(screen.queryByRole("button", { name: "Add a user" })).toBeNull();
  });
});
