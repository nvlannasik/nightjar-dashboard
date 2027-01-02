import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, vi } from "vitest";
import type { components } from "../api/schema";
import { incident, NOW, openCount } from "./fixtures";
import { thread, threads } from "./memory";
import { json, meOf, mockApi, renderApp, type Handler } from "./harness";

export const TS = "1797920640.104529";
export const INC_TS = "1797900000.000100";
export type Q = components["schemas"]["AskedQuestion"];
type T = components["schemas"]["Thread"];

/** A question of the dashboard as the agent reports it (the person is alice, who is signed in). */
export const question = (o: Partial<Q> = {}): Q => ({
  id: "q-11111111", by: "alice", text: "why did it restart?", asked_at: new Date(Date.parse(NOW)).toISOString(), status: "open",
  answer: null, warning: null, ended_at: null, ...o,
});

/** What the agent holds, changed by the test as the turn goes on. */
export const world: { thread: T } = { thread: { ...thread, question: null } };
export const setQuestion = (o: Partial<Q> | null) => { world.thread = { ...world.thread, question: o === null ? null : question(o) }; };

export const setup = (role: "admin" | "developer" | "read_only" = "developer", post: Handler = () => json(202, { status: "queued" }), extra: Record<string, Handler> = {}) => {
  world.thread = { ...thread, question: null };
  return mockApi({
    "GET /auth/me": () => json(200, meOf({ role })),
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /incidents": () => json(200, { items: [], total: 0, has_more: false, clusters: [] }),
    "GET /memory/threads": () => json(200, threads),
    [`GET /memory/threads/${TS}`]: () => json(200, world.thread),
    [`GET /memory/threads/${INC_TS}`]: () => json(200, { ...world.thread, thread_ts: INC_TS }),
    "GET /incidents/431": () => json(200, incident),
    "GET /incidents/112": () => json(200, incident),
    "GET /incidents/112/harness": () => json(200, { items: [] }),
    [`POST /threads/${TS}/messages`]: post,
    [`POST /threads/${INC_TS}/messages`]: post,
    ...extra,
  });
};
type Seen = ReturnType<typeof setup>;
export const reads = (seen: Seen, ts = TS) => seen.filter((s) => s.method === "GET" && s.path === `/memory/threads/${ts}`).length;
export const posts = (seen: Seen) => seen.filter((s) => s.method === "POST");
/** Time in small steps, each in its own `act`: React draws between the timers, as a browser does (one big `act` holds the drawing to the end). */
export const steps = async (ms: number, step = 250) => { for (let t = 0; t < ms; t += step) await act(async () => { await vi.advanceTimersByTimeAsync(step); }); };
export const settle = (ms = 100) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
// shouldAdvanceTime: user-event clicks hang under fully faked timers.
export const user = () => userEvent.setup({ delay: null });
export const field = () => screen.getByRole("textbox", { name: "Write to the agent" });
export const status = () => screen.getAllByRole("status").map((s) => s.textContent).join("|");
export const open = async (path = `/memory/threads/${TS}`) => { renderApp(path); await settle(); await settle(); };
export const READING = "The agent is reading. The answer comes here and in the Slack thread.";

export function fakeClock() {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"], shouldAdvanceTime: true });
    vi.setSystemTime(new Date(NOW));
    sessionStorage.clear();
  });
  afterEach(() => vi.useRealTimers());
}
