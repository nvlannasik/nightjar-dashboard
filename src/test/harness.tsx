import { render, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router/dom";
import { expect, vi } from "vitest";
import { setSessionEnded } from "../api/session";
import { queryClient } from "../api/queryClient";
import { createAppRouter } from "../app/router";
import type { components } from "../api/schema";

export type User = components["schemas"]["User"];
export const user = (o: Partial<User> = {}): User => ({
  id: 1, username: "alice", display_name: "Alice", email: null, role: "admin",
  disabled: false, created_at: "2026-12-01T00:00:00Z", last_login_at: null, ...o,
});
export const meOf = (o: Partial<User> = {}) => ({ user: user(o), csrf_token: "csrf-1" });

export const json = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status, headers: { "content-type": "application/json", ...headers },
  });
export const apiError = (status: number, code: string, message: string, headers = {}) =>
  json(status, { error: { code, message } }, headers);

export type Handler = (req: Request, body: unknown) => Response | Promise<Response>;
export type Seen = { method: string; path: string; headers: Headers; body: unknown };

/** Stubs global fetch with a route table keyed "METHOD /path" (path relative to /api/v1). */
export function mockApi(routes: Record<string, Handler>) {
  const seen: Seen[] = [];
  vi.stubGlobal("fetch", async (input: Request) => {
    const url = new URL(input.url);
    const path = url.pathname.replace(/^\/api\/v1/, "");
    const text = ["GET", "HEAD"].includes(input.method) ? "" : await input.clone().text();
    const body = text ? JSON.parse(text) : undefined;
    seen.push({ method: input.method, path, headers: input.headers, body });
    const h = routes[`${input.method} ${path}`];
    if (!h) return apiError(500, "unmocked", `no mock for ${input.method} ${path}`);
    return h(input, body);
  });
  return seen;
}

export function renderApp(path: string) {
  queryClient.clear();
  setSessionEnded(false); // module state, like the cache: one test's ended session is not the next one's
  const router = createAppRouter([path]);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** A phone keyboard must not capitalise or correct a username: the API takes lower case only. */
export function expectPlainTyping(el: HTMLElement) {
  expect(el).toHaveAttribute("autocapitalize", "none");
  expect(el).toHaveAttribute("autocorrect", "off");
  expect(el).toHaveAttribute("spellcheck", "false");
}

/** The sidebar, once the shell has drawn it (a `header` is a banner to the test library wherever it stands, so the class is the handle). */
export async function findRail() {
  return within(await waitFor(() => {
    const r = document.querySelector<HTMLElement>(".nj-rail");
    if (!r) throw new Error("no sidebar yet");
    return r;
  }));
}
