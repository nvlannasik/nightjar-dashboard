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

// jsdom has <dialog> but not showModal()/close(); this is the part of the platform's behaviour
// the app relies on (open attribute, a close event), so tests see a real `<dialog open>`.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

// jsdom does not implement scrolling, and ScrollRestoration scrolls on every navigation.
window.scrollTo = () => {};

// jsdom has neither; cmdk (the finder) measures its list and scrolls the chosen item into view.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ??= () => {};
