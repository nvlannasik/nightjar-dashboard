import { describe, expect, it } from "vitest";
import { inventoryBig, model, shop } from "../test/cluster";
import { buildClusterGraph } from "./cluster-graph";
import { LANES, layoutLanes } from "./cluster-layout";

const laid = (ns = shop) => layoutLanes(buildClusterGraph(ns, { state: "read", model }));
const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("layoutLanes", () => {
  it("a card's x is its lane and its y is its row, so a row is one line", () => {
    const { boxes } = laid();
    const at = (id: string) => boxes.find((b) => b.id === id)!;
    expect(at("wl/Deployment/storefront").x).toBe(at("wl/Deployment/orders-api").x);
    expect(at("wl/Deployment/storefront").y).toBe(at("svc/storefront").y);
    expect(at("svc/storefront").y).toBe(at("host/shop.example").y);
    expect(at("decl/Deployment/storefront").y).toBe(at("wl/Deployment/storefront").y);
    expect(at("wl/Deployment/orders-api").y).toBeGreaterThan(at("wl/Deployment/storefront").y);
    const xs = LANES.map((l) => at({ host: "host/shop.example", service: "svc/storefront", workload: "wl/Deployment/storefront", declared: "decl/Deployment/storefront" }[l.lane]).x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });
  it("the four headings stand over their lanes, above every card", () => {
    const { heads, boxes } = laid();
    expect(heads.map((h) => h.label)).toEqual(["Address", "Service", "Runs", "Declared in"]);
    expect(Math.max(...heads.map((h) => h.y + h.height))).toBeLessThanOrEqual(Math.min(...boxes.map((b) => b.y)));
  });
  it("nothing overlaps, in a namespace of 30 workloads either, and everything is inside the drawing", () => {
    for (const ns of [shop, inventoryBig.namespaces.find((n) => n.name === "batch")!]) {
      const { boxes, heads, width, height } = laid(ns);
      const all = [...boxes, ...heads];
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
      for (const b of all) expect([b.x >= 0, b.y >= 0, b.x + b.width <= width, b.y + b.height <= height]).toEqual([true, true, true, true]);
    }
  });
  it("the drawing is about as wide as the page's column, so that it is fitted and not scrolled", () => {
    expect(laid().width).toBeLessThanOrEqual(840);
  });
});
