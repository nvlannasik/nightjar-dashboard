import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Button, IconButton, LinkButton } from "./button";

describe("Button", () => {
  it("is a quiet-by-default secondary button that does not submit a form unless it says so", () => {
    render(<Button>Copy Markdown</Button>);
    const b = screen.getByRole("button", { name: "Copy Markdown" });
    expect(b).toHaveClass("nj-btn", "nj-btn--secondary");
    expect(b).toHaveAttribute("type", "button");
  });
  it("takes the three kinds and an icon before the words", () => {
    render(<><Button kind="primary">A</Button><Button kind="quiet">B</Button><Button icon="copy">C</Button></>);
    expect(screen.getByRole("button", { name: "A" })).toHaveClass("nj-btn--primary");
    expect(screen.getByRole("button", { name: "B" })).toHaveClass("nj-btn--quiet");
    const c = screen.getByRole("button", { name: "C" });
    expect(c.firstElementChild).toHaveClass("nj-icon");
    expect(c.firstElementChild).toHaveClass("lucide-copy");
  });
  it("busy keeps its name, turns its ring, stays focusable, and a second press does nothing", async () => {
    const onClick = vi.fn();
    render(<Button kind="primary" busy icon="copy" onClick={onClick}>Create the account</Button>);
    const b = screen.getByRole("button", { name: "Create the account" });
    expect(b).toHaveAttribute("aria-busy", "true");
    expect(b).not.toBeDisabled();
    expect(b.querySelectorAll("svg")).toHaveLength(1);
    expect(b.querySelector("svg")).toHaveClass("nj-turn", "lucide-loader-circle");
    await userEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
    b.focus();
    expect(b).toHaveFocus();
  });
  it("busy stops a submit button from submitting the form again", async () => {
    const onSubmit = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
    render(<form onSubmit={onSubmit}><Button type="submit" busy>Save</Button></form>);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it("not busy, it is pressed and says nothing about busy", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    const b = screen.getByRole("button", { name: "Go" });
    expect(b).not.toHaveAttribute("aria-busy");
    await userEvent.click(b);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it("disabled is the platform's", () => {
    render(<Button disabled>Try now</Button>);
    expect(screen.getByRole("button", { name: "Try now" })).toBeDisabled();
  });
});

describe("LinkButton", () => {
  const inRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
  it("to is a router link in the same tab", () => {
    inRouter(<LinkButton to="/incidents" kind="primary">All incidents</LinkButton>);
    const a = screen.getByRole("link", { name: "All incidents" });
    expect(a).toHaveAttribute("href", "/incidents");
    expect(a).toHaveClass("nj-btn", "nj-btn--primary");
    expect(a).not.toHaveAttribute("target");
  });
  it("href is an outside address in a new tab, and says so to a screen reader", () => {
    inRouter(<LinkButton href="https://git.example/shop/pull/18" icon="external">Open the pull request</LinkButton>);
    const a = screen.getByRole("link", { name: "Open the pull request (opens in a new tab)" });
    expect(a).toHaveAttribute("href", "https://git.example/shop/pull/18");
    expect(a).toHaveAttribute("target", "_blank");
    expect(a).toHaveAttribute("rel", "noreferrer noopener");
  });
  it("an address that is not http(s) is text, never a link", () => {
    inRouter(<LinkButton href="javascript:alert(1)">Open it</LinkButton>);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Open it")).toBeInTheDocument();
  });
});

describe("IconButton", () => {
  it("is named by its label, framed on request", () => {
    render(<><IconButton icon="more" label="More for bob" /><IconButton icon="refresh" label="Refresh" framed /></>);
    expect(screen.getByRole("button", { name: "More for bob" })).toHaveClass("nj-iconbtn");
    expect(screen.getByRole("button", { name: "More for bob" })).not.toHaveClass("nj-iconbtn--framed");
    expect(screen.getByRole("button", { name: "Refresh" })).toHaveClass("nj-iconbtn", "nj-iconbtn--framed");
    expect(screen.getByRole("button", { name: "Refresh" })).toHaveAttribute("type", "button");
  });
});
