import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ICON_NAMES, Icon } from "./icon";

// The design's icons.json: the name a part uses, and the Lucide icon behind it.
const DESIGN: [string, string][] = [
  ["overview", "layout-grid"],
  ["incidents", "activity"],
  ["postmortems", "file-text"],
  ["digests", "sunrise"],
  ["hosts", "server"],
  ["topology", "share-2"],
  ["cluster", "hexagon"],
  ["memory", "database"],
  ["conversations", "messages-square"],
  ["context", "book-open-text"],
  ["harness", "shield-check"],
  ["benchmark", "target"],
  ["people", "users"],
  ["users", "user-cog"],
  ["account", "circle-user"],
  ["checking", "loader-circle"],
  ["fixed", "circle-check"],
  ["cleared", "check"],
  ["no-fix", "circle-minus"],
  ["failed", "circle-exclamation-point"],
  ["deploy", "git-commit-horizontal"],
  ["thread", "message-square"],
  ["clock", "clock"],
  ["search", "search"],
  ["filter", "list-filter"],
  ["close", "x"],
  ["back", "chevron-left"],
  ["next", "chevron-right"],
  ["open", "chevron-down"],
  ["external", "external-link"],
  ["copy", "copy"],
  ["refresh", "refresh-cw"],
  ["undo", "undo-2"],
  ["menu", "menu"],
  ["more", "ellipsis"],
  ["lock", "lock"],
  ["light", "sun"],
  ["dark", "moon"],
  ["system", "monitor"],
  ["sign-out", "log-out"],
  ["download", "download"],
  ["plus", "plus"],
  ["disk", "hard-drive"],
  ["cpu", "cpu"],
  ["globe", "globe"],
  ["box", "box"],
  ["git", "git-branch"],
  ["bell", "bell"],
  ["key", "key-round"],
  ["wrench", "wrench"],
  ["layers", "layers"],
  ["plug", "plug"],
  ["queue", "inbox"],
  ["minus", "minus"],
  ["maximize", "maximize"],
  ["calendar", "calendar"],
];

describe("Icon", () => {
  it("has exactly the design's names", () => {
    expect([...ICON_NAMES].sort()).toEqual(DESIGN.map(([n]) => n).sort());
    expect(DESIGN).toHaveLength(56);
  });
  it.each(DESIGN)("%s draws the Lucide icon %s", (name, lucide) => {
    const { container } = render(<Icon name={name as never} />);
    const svg = container.querySelector("svg")!;
    // Lucide marks each svg with the name of its icon: that pins the map, not only the key list.
    expect(svg).toHaveClass(`lucide-${lucide}`);
    expect(svg.querySelector("path, circle, rect, line, polyline, ellipse, polygon")).not.toBeNull();
  });
  it("is hidden from a screen reader and carries the design's class", () => {
    const { container } = render(<Icon name="close" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveClass("nj-icon");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).not.toHaveAttribute("data-size");
    expect(svg).not.toHaveClass("nj-turn");
  });
  it("says its size to the stylesheet only when it is not 18", () => {
    for (const s of [15, 22, 30] as const) {
      const { container } = render(<Icon name="close" size={s} />);
      expect(container.querySelector("svg")).toHaveAttribute("data-size", String(s));
    }
  });
  it("turns when asked", () => {
    const { container } = render(<Icon name="checking" turn />);
    expect(container.querySelector("svg")).toHaveClass("nj-icon", "nj-turn");
  });
});
