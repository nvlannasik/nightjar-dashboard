import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import { topology, topologyLong } from "../test/topology";
import { markDragEnd } from "./drag";
import TopologyMap from "./TopologyMap";
import { buildGraph } from "./topology-graph";

// jsdom has no layout: a frame of this width is what the map measures.
const frame = (px: number) => vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(px);
class Matrix { m41 = 0; m42 = 0; m22 = 1; constructor(public init?: string) { } }
vi.stubGlobal("DOMMatrixReadOnly", Matrix);

const draw = (t = topology, current = "mcp") => {
  const router = createMemoryRouter([{ path: "*", element: <TopologyMap graph={buildGraph(t)} current={current} to={(id) => `?node=${encodeURIComponent(id)}`} /> }], { initialEntries: ["/topology"] });
  render(<RouterProvider router={router} />);
  return router;
};
const map = () => within(document.querySelector<HTMLElement>(".nj-map")!);
afterEach(() => vi.restoreAllMocks());

describe("the map", () => {
  it("a node is a link with its name and what it is, and one that is not set up says so", async () => {
    frame(1400);
    draw();
    expect(await map().findByRole("link", { name: "nightjar provider router" })).toHaveClass("nj-node--me");
    expect(map().getByRole("link", { name: "GitOps remediation (SQS) not set up" })).toHaveClass("nj-node--off");
    expect(map().getByRole("link", { name: "heavy-a large-1, large work" })).toHaveAttribute("href", "/topology?node=backend%3Aheavy-a");
    expect(document.querySelectorAll(".nj-node")).toHaveLength(13); // and the library's own credit is a link too
  });

  it("the chosen one is marked in the DOM, and only it", async () => {
    frame(1400);
    draw(topology, "out-3");
    await map().findByRole("link", { name: /^GitOps/ });
    const on = map().getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "true");
    expect(on.map((a) => a.textContent)).toEqual(["GitOps remediation (SQS) not set up"]);
    expect(on[0]).toHaveClass("nj-node--on");
  });

  it("a click chooses; the click that ends a drag does not", async () => {
    frame(1400);
    const router = draw();
    const slack = await map().findByRole("link", { name: /^Slack/ });
    markDragEnd();
    // fireEvent: jsdom gives a mouse event no `view`, which the map's own drag handler reads
    fireEvent.click(slack);
    expect(router.state.location.search).toBe("");
    await new Promise((r) => setTimeout(r, 230));
    fireEvent.click(slack);
    await vi.waitFor(() => expect(router.state.location.search).toBe("?node=in-0"));
  });

  it("wide, it has Zoom out, Zoom in and Fit, by name", async () => {
    frame(1400);
    draw();
    await map().findByRole("link", { name: /^Slack/ });
    for (const name of ["Zoom out", "Zoom in", "Fit the map"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
    expect(document.querySelector(".nj-map")).not.toHaveAttribute("data-compact");
  });

  it("narrow, it keeps its size and the frame scrolls; no button zooms what a finger scrolls", async () => {
    frame(390);
    draw();
    await map().findByRole("link", { name: /^Slack/ });
    expect(document.querySelector(".nj-map")).toHaveAttribute("data-compact", "true");
    expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
    const canvas = document.querySelector<HTMLElement>(".nj-map__canvas")!;
    expect(parseInt(canvas.style.width)).toBeGreaterThan(390);
  });

  it("narrow, a card takes a tap (pointer events on) and is not dragged by a finger; wide, it is dragged", async () => {
    frame(390);
    draw();
    await map().findByRole("link", { name: /^Slack/ });
    const cards = [...document.querySelectorAll<HTMLElement>(".react-flow__node")];
    expect(cards.length).toBeGreaterThan(0);
    for (const n of cards) { expect(n.style.pointerEvents).toBe("all"); expect(n).not.toHaveClass("draggable"); }
    cleanup();
    vi.restoreAllMocks();
    frame(1400);
    draw();
    await map().findByRole("link", { name: /^Slack/ });
    for (const n of document.querySelectorAll<HTMLElement>(".react-flow__node")) { expect(n.style.pointerEvents).toBe("all"); expect(n).toHaveClass("draggable"); }
  });

  it("more than twelve cards are one stop: a Skip the map link before it, no tab stop on a card, and the frame can be scrolled by key", async () => {
    frame(1400);
    draw();
    const skip = await screen.findByRole("link", { name: "Skip the map" });
    expect(document.querySelectorAll(".nj-node").length).toBeGreaterThan(12);
    expect([...document.querySelectorAll(".nj-node")].every((a) => a.getAttribute("tabindex") === "-1")).toBe(true);
    const frameBox = screen.getByRole("group", { name: "What the agent depends on, as a map" });
    expect(frameBox).toHaveAttribute("tabindex", "0");
    fireEvent.click(skip);
    expect(document.activeElement).toBe(document.querySelector(".nj-map > span"));
  });

  it("twelve cards or fewer keep every card a tab stop, and no skip link", async () => {
    frame(1400);
    draw({ ...topology, backends: [] });
    await map().findByRole("link", { name: /^Slack/ });
    expect(document.querySelectorAll(".nj-node").length).toBeLessThanOrEqual(12);
    expect(screen.queryByRole("link", { name: "Skip the map" })).toBeNull();
    expect(map().getByRole("link", { name: /^Slack/ })).not.toHaveAttribute("tabindex");
  });

  it("on a touch screen a card is never dragged, even wide, and the zoom buttons stay", async () => {
    frame(1400);
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === "(pointer: coarse)", addEventListener() {}, removeEventListener() {} }));
    draw();
    await map().findByRole("link", { name: /^Slack/ });
    for (const n of document.querySelectorAll<HTMLElement>(".react-flow__node")) expect(n).not.toHaveClass("draggable");
    expect(document.querySelector(".nj-map")).toHaveAttribute("data-touch", "true");
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeInTheDocument();
    vi.unstubAllGlobals();
    vi.stubGlobal("DOMMatrixReadOnly", Matrix);
  });

  it("a name of sixty characters is in the node whole (the ellipsis is the stylesheet's)", async () => {
    frame(1400);
    draw(topologyLong);
    const name = topologyLong.backends[0]!.name;
    expect(name.length).toBeGreaterThanOrEqual(60);
    expect((await map().findByText(name)).tagName).toBe("B");
  });
});
