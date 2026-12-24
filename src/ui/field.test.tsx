import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Field, Input, RadioCards } from "./field";

const plain = (a: object) => <Input defaultValue="carol" {...a} />;

describe("Field", () => {
  it("ties the label to the control", () => {
    render(<Field label="Username">{(a) => plain(a)}</Field>);
    const input = screen.getByLabelText("Username");
    expect(input).toHaveClass("nj-input");
    expect(input.closest(".nj-field")).not.toBeNull();
    expect(input).not.toHaveAttribute("aria-describedby");
    expect(input).not.toHaveAttribute("aria-invalid");
  });
  it("puts help under the control and ties it by aria-describedby", () => {
    render(<Field label="Username" help="Small letters, digits, dots and dashes.">{plain}</Field>);
    const input = screen.getByLabelText("Username");
    const help = screen.getByText("Small letters, digits, dots and dashes.");
    expect(help).toHaveClass("nj-field__help");
    expect(input).toHaveAccessibleDescription("Small letters, digits, dots and dashes.");
  });
  it("an error marks the control invalid, is announced, carries its mark and is its description", () => {
    render(<Field label="Username" help="Help." error="This name is taken. Choose another.">{plain}</Field>);
    const input = screen.getByLabelText("Username");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const err = screen.getByRole("alert");
    expect(err).toHaveClass("nj-field__error");
    expect(err).toHaveTextContent("This name is taken. Choose another.");
    expect(err.querySelector("svg")).toHaveAttribute("data-size", "15");
    expect(input).toHaveAccessibleDescription("Help. This name is taken. Choose another.");
  });
  it("invalid marks a control whose fault is told under its neighbour, with no message of its own", () => {
    render(<Field label="Username" invalid>{plain}</Field>);
    expect(screen.getByLabelText("Username")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("says optional in the label", () => {
    render(<Field label="Name" optional>{plain}</Field>);
    expect(screen.getByLabelText("Name (optional)")).toBeInTheDocument();
    expect(screen.getByText("(optional)")).toHaveClass("nj-muted");
  });
  it("gives two fields two ids", () => {
    render(<><Field label="A">{plain}</Field><Field label="B">{plain}</Field></>);
    expect(screen.getByLabelText("A").id).not.toBe(screen.getByLabelText("B").id);
  });
});

describe("Input", () => {
  it("keeps the caller's class and props", () => {
    render(<Input aria-label="Password" className="nj-mono" type="password" />);
    expect(screen.getByLabelText("Password")).toHaveClass("nj-input", "nj-mono");
  });
});

const ROLES = [
  { value: "reader", label: "Reader", help: "Sees incidents." },
  { value: "developer", label: "Developer", help: "Also sees memory." },
] as const;
function Cards({ start = "developer" }: { start?: "reader" | "developer" }) {
  const [v, set] = useState<"reader" | "developer">(start);
  return <RadioCards legend="Role" name="role" value={v} onChange={set} options={[...ROLES]} />;
}

describe("RadioCards", () => {
  it("is a group named by its legend, one radio per option named by its label and described by its help", () => {
    render(<Cards />);
    const group = screen.getByRole("group", { name: "Role" });
    expect(group.querySelector(".nj-radio")).not.toBeNull();
    const reader = within(group).getByRole("radio", { name: "Reader" });
    expect(reader).toHaveAccessibleDescription("Sees incidents.");
    expect(reader).toHaveAttribute("name", "role");
    expect(reader).not.toBeChecked();
    expect(within(group).getByRole("radio", { name: "Developer" })).toBeChecked();
  });
  it("chooses with a click on the card and with the arrow keys", async () => {
    render(<Cards />);
    await userEvent.click(screen.getByText("Sees incidents."));
    expect(screen.getByRole("radio", { name: "Reader" })).toBeChecked();
    screen.getByRole("radio", { name: "Reader" }).focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Developer" })).toBeChecked();
  });
});
