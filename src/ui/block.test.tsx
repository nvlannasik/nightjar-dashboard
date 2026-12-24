import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Block } from "./block";

const block = (kind: "needs" | "working" | "held" | "failed", extra = {}) =>
  render(<Block kind={kind} title="Needs your approval" meta="proposed 4 minutes ago" what="Raise the memory limit" why="It grew." actions={<button>Approve</button>} {...extra} />).container;

describe("Block", () => {
  it("is the design's block: mark, text with the word that opens it, what, why, actions", () => {
    const c = block("needs");
    const b = c.firstElementChild!;
    expect(b.tagName).toBe("SECTION");
    expect(b).toHaveClass("nj-block", "nj-block--needs");
    expect(b.firstElementChild!.tagName.toLowerCase()).toBe("svg");
    expect(b.querySelector(".nj-block__kind")).toHaveTextContent("Needs your approval proposed 4 minutes ago");
    expect(b.querySelector(".nj-block__kind span")).toHaveTextContent("proposed 4 minutes ago");
    expect(b.querySelector(".nj-block__what")).toHaveTextContent("Raise the memory limit");
    expect(b.querySelector(".nj-block__why")).toHaveTextContent("It grew.");
    expect(b.querySelector(".nj-actions")).toContainElement(screen.getByRole("button", { name: "Approve" }));
  });
  it("draws the eye for needs, the turning check for working, and the others by their kind", () => {
    expect(block("needs").querySelector("svg circle")).not.toBeNull();
    expect(block("working").querySelector("svg.nj-turn")).not.toBeNull();
    expect(block("held").querySelector("svg.lucide-circle-check")).not.toBeNull();
    expect(block("failed").querySelector("svg.lucide-circle-alert, svg.lucide-circle-exclamation-point")).not.toBeNull();
    expect(block("failed").firstElementChild).toHaveClass("nj-block--failed");
  });
  it("leaves out what it was not given, and a small one has no mark", () => {
    const c = render(<Block kind="working" title="Checking" what="x" small />).container;
    expect(c.firstElementChild).toHaveClass("nj-block--small");
    expect(c.querySelector("svg")).toBeNull();
    expect(c.querySelector(".nj-block__why, .nj-actions, .nj-block__kind span")).toBeNull();
    // the word that opens it stays for a screen reader
    expect(c.querySelector(".nj-block__kind")).toHaveClass("nj-sr");
    expect(c.querySelector(".nj-block__kind")).toHaveTextContent("Checking");
  });
});
