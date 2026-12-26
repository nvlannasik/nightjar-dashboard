import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, json, mockApi } from "../test/harness";
import { REFRESH_MS, useDigests, useHarness, useIncident, useIncidents, useOpenCount, useOverview, usePostmortem, usePostmortems } from "./queries";

const page = (n: number) => json(200, { items: [], total: n, capped: false, has_more: false, clusters: [] });
function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, wrapper };
}
const q = (seen: { path: string }[], p: string) => seen.filter((s) => s.path === p).length;

afterEach(() => vi.useRealTimers());

// Under fake setInterval, RTL's waitFor (which polls with setInterval) would never tick; this
// polls with the real setTimeout, which the tests below leave alone.
async function until(check: () => boolean) {
  for (let i = 0; i < 400; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error("condition not reached");
}

describe("useIncidents", () => {
  it("keys on the query with undefined dropped and the page defaulted, so equal asks share an entry", async () => {
    mockApi({ "GET /incidents": () => page(1) });
    const { qc, wrapper } = setup();
    const a = renderHook(() => useIncidents({ severity: undefined, state: "open" }, { live: false }), { wrapper });
    await waitFor(() => expect(a.result.current.isSuccess).toBe(true));
    expect(qc.getQueryData(["incidents", { state: "open", page: 1 }])).toBeDefined();
    const b = renderHook(() => useIncidents({ page: 1, state: "open" }, { live: false }), { wrapper });
    expect(b.result.current.data).toBeDefined(); // the same entry, no second wait
  });

  it("sends the page and the filters to the API", async () => {
    let sent = "";
    mockApi({ "GET /incidents": (req) => { sent = new URL(req.url).search; return page(1); } });
    const { wrapper } = setup();
    const { result } = renderHook(() => useIncidents({ namespace: "shop", severity: undefined }, { live: false }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(new URLSearchParams(sent).get("namespace")).toBe("shop");
    expect(new URLSearchParams(sent).get("page")).toBe("1");
    expect(sent).not.toContain("severity");
  });

  it("keeps the previous page's rows while the next one loads", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    mockApi({
      "GET /incidents": async (req) => {
        const p = new URL(req.url).searchParams.get("page");
        if (p === "2") await gate;
        return page(p === "2" ? 2 : 1);
      },
    });
    const { wrapper } = setup();
    const { result, rerender } = renderHook(({ p }) => useIncidents({ page: p }, { live: false }), { wrapper, initialProps: { p: 1 } });
    await waitFor(() => expect(result.current.data?.total).toBe(1));
    rerender({ p: 2 });
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data?.total).toBe(1);
    release();
    await waitFor(() => expect(result.current.data?.total).toBe(2));
  });

  it("live refetches every REFRESH_MS, and not live does not", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] }); // waitFor keeps the real setTimeout
    const seen = mockApi({ "GET /incidents": () => page(1) });
    const { wrapper } = setup();
    const live = renderHook(() => useIncidents({}, { live: true }), { wrapper });
    await until(() => live.result.current.isSuccess === true);
    act(() => { vi.advanceTimersByTime(REFRESH_MS); });
    await until(() => q(seen, "/incidents") === 2);
    live.unmount();

    const calm = setup();
    const before = q(seen, "/incidents");
    const still = renderHook(() => useIncidents({ namespace: "other" }, { live: false }), { wrapper: calm.wrapper });
    await until(() => still.result.current.isSuccess === true);
    act(() => { vi.advanceTimersByTime(REFRESH_MS * 3); });
    await new Promise((r) => setTimeout(r, 30));
    expect(q(seen, "/incidents")).toBe(before + 1);
  });
});

describe("a hidden tab", () => {
  it("stops polling, so a tab nobody looks at costs the agent nothing", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const seen = mockApi({ "GET /incidents": () => page(1) });
    const { wrapper } = setup();
    const { result } = renderHook(() => useIncidents({}, { live: true }), { wrapper });
    await until(() => result.current.isSuccess === true);
    focusManager.setFocused(false);
    try {
      act(() => { vi.advanceTimersByTime(REFRESH_MS * 3); });
      await new Promise((r) => setTimeout(r, 30));
      expect(q(seen, "/incidents")).toBe(1);
    } finally { focusManager.setFocused(undefined); }
  });
});

describe("the other reads", () => {
  it("useOverview, useOpenCount and useIncident are live", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] }); // waitFor keeps the real setTimeout
    const seen = mockApi({
      "GET /overview": () => json(200, {}), "GET /incidents/open-count": () => json(200, { count: 3, capped: false }),
      "GET /incidents/7": () => json(200, { id: 7 }),
    });
    const { wrapper } = setup();
    renderHook(() => useOverview("7d"), { wrapper });
    renderHook(() => useOpenCount(), { wrapper });
    renderHook(() => useIncident(7), { wrapper });
    await until(() => seen.length === 3);
    act(() => { vi.advanceTimersByTime(REFRESH_MS); });
    await until(() => q(seen, "/overview") === 2);
    await until(() => q(seen, "/incidents/open-count") === 2);
    await until(() => q(seen, "/incidents/7") === 2);
  });

  it("useOverview sends the reader's zone, and leaves it out when the browser names none", async () => {
    const asked: URLSearchParams[] = [];
    const zone = vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions");
    mockApi({ "GET /overview": (req) => { asked.push(new URL(req.url).searchParams); return json(200, {}); } });
    const { wrapper } = setup();
    zone.mockReturnValue({ timeZone: "Asia/Jakarta" } as Intl.ResolvedDateTimeFormatOptions);
    const first = renderHook(() => useOverview("7d"), { wrapper });
    await until(() => asked.length === 1);
    expect(asked[0]!.get("tz")).toBe("Asia/Jakarta");
    expect(asked[0]!.get("range")).toBe("7d");
    // another zone is another cache entry, never the first one's days
    // the first hook goes before the zone changes: still mounted, it would ask again under the new zone and race the count
    first.unmount();
    zone.mockReturnValue({ timeZone: "" } as Intl.ResolvedDateTimeFormatOptions);
    renderHook(() => useOverview("7d"), { wrapper });
    await until(() => asked.length === 2);
    expect(asked[1]!.has("tz")).toBe(false);
  });

  it("usePostmortem, usePostmortems and useDigests read once", async () => {
    const seen = mockApi({
      "GET /incidents/7/postmortem": () => json(200, { incident_id: 7 }),
      "GET /postmortems": () => json(200, { items: [] }), "GET /digests": () => json(200, { items: [] }),
    });
    const { wrapper } = setup();
    const r = renderHook(() => [usePostmortem(7), usePostmortems(), useDigests()], { wrapper });
    await waitFor(() => expect(r.result.current.every((x) => x.isSuccess)).toBe(true));
    expect(seen.map((s) => s.path).sort()).toEqual(["/digests", "/incidents/7/postmortem", "/postmortems"]);
  });

  it("a 404 is an ApiError a page can tell from an outage", async () => {
    mockApi({ "GET /incidents/9": () => apiError(404, "not_found", "no such incident") });
    const { wrapper } = setup();
    const { result } = renderHook(() => useIncident(9), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ status: 404, code: "not_found" });
  });

  it("useHarness asks only when it is enabled", async () => {
    const seen = mockApi({ "GET /incidents/7/harness": () => json(200, { items: [] }) });
    const { wrapper } = setup();
    const off = renderHook(() => useHarness(7, false), { wrapper });
    await new Promise((r) => setTimeout(r, 30));
    expect(seen).toHaveLength(0);
    off.unmount();
    const on = renderHook(() => useHarness(7, true), { wrapper });
    await waitFor(() => expect(on.result.current.isSuccess).toBe(true));
    expect(seen).toHaveLength(1);
  });
});
