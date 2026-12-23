import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { createMemoryRouter, Link, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { useHashScroll } from "./useHashScroll";

const scrolled: (string | null)[] = [];
Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.id); };
afterEach(() => { scrolled.length = 0; });

function Page({ ready = true }: { ready?: boolean }) {
  useHashScroll(ready);
  const [, bump] = useState(0);
  return (
    <>
      <Link to="#a">to a</Link>
      <button onClick={() => bump((n) => n + 1)}>refetch</button>
      <section id="a" /><section id="b" />
    </>
  );
}
const at = (hash: string, ready = true) => {
  const router = createMemoryRouter([{ path: "/p", element: <Page ready={ready} /> }], { initialEntries: [`/p${hash}`] });
  const view = render(<RouterProvider router={router} />);
  return { router, view };
};

describe("useHashScroll", () => {
  it("scrolls to the element a good hash names, once, and not again on a re-render", async () => {
    at("#b");
    expect(scrolled).toEqual(["b"]);
    await userEvent.click(document.querySelector("button")!);
    expect(scrolled).toEqual(["b"]);
  });
  it("waits for the data: not before `ready`, then once", () => {
    const { router, view } = at("#b", false);
    expect(scrolled).toEqual([]);
    view.rerender(<RouterProvider router={createMemoryRouter([{ path: "/p", element: <Page ready /> }], { initialEntries: ["/p#b"] })} />);
    expect(router.state.location.hash).toBe("#b");
    expect(scrolled).toEqual(["b"]);
  });
  // An error in an effect is not thrown by render(): React reports it, and the page is replaced.
  it.each(["#%", "#%E0%A4%A", "#%zz"])("a malformed hash %s neither throws nor scrolls, and the page stays", (hash) => {
    const errors: unknown[] = [];
    const on = (e: ErrorEvent) => { errors.push(e.error); e.preventDefault(); };
    window.addEventListener("error", on);
    at(hash);
    window.removeEventListener("error", on);
    expect(errors).toEqual([]);
    expect(document.getElementById("a")).not.toBeNull();
    expect(scrolled).toEqual([]);
  });
  it("a hash that names no element does nothing", () => {
    at("#nowhere");
    expect(scrolled).toEqual([]);
  });
  it("no hash does nothing", () => {
    at("");
    expect(scrolled).toEqual([]);
  });
  it("a second navigation to the same hash scrolls again", async () => {
    at("#a");
    expect(scrolled).toEqual(["a"]);
    await userEvent.click(document.querySelector("a")!);
    expect(scrolled).toEqual(["a", "a"]);
  });
});
