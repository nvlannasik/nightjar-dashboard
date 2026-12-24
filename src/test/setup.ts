import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// findBy*/waitFor default to 1 s, which a loaded CI runner or a Pi misses (Users.test failed
// one run in six under load); a real failure still fails, five seconds later.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

// jsdom does not implement scrolling, and ScrollRestoration scrolls on every navigation.
window.scrollTo = () => {};

// jsdom has neither; cmdk (the finder) measures its list and scrolls the chosen item into view.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ??= () => {};
