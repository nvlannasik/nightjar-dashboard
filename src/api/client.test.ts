import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, call } from "./client";
import { setForbidden, useForbidden } from "./forbidden";
import { useSessionEnded } from "./session";
import { setSessionEnded } from "./session";
import { queryClient } from "./queryClient";
import { ME_KEY } from "./client";
import { apiError, meOf, mockApi, json } from "../test/harness";
import { renderHook } from "@testing-library/react";

describe("api client", () => {
  it("adds the CSRF header on writes", async () => {
    const seen = mockApi({
      "GET /users": () => json(200, { items: [] }),
      "POST /auth/logout": () => json(204),
    });
    queryClient.clear();
    queryClient.setQueryData(ME_KEY, meOf());
    await api.GET("/users");
    await api.POST("/auth/logout");
    expect(seen[0]?.headers.get("X-CSRF-Token")).toBeNull();
    expect(seen[1]?.headers.get("X-CSRF-Token")).toBe("csrf-1");
  });

  describe("a request with no answer", () => {
    afterEach(() => vi.useRealTimers());
    // A fetch that answers nothing, ever, and gives up when it is aborted, as the browser's does.
    const hang = () => {
      const signals: AbortSignal[] = [];
      vi.stubGlobal("fetch", (req: Request) => new Promise((_, reject) => {
        signals.push(req.signal);
        req.signal.addEventListener("abort", () => reject(req.signal.reason));
      }));
      return signals;
    };
    it("a read counts as failed after 45 s, and its connection is given up", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const signals = hang();
      const read = api.GET("/users").then(() => "answered", () => "failed");
      await vi.advanceTimersByTimeAsync(44_000);
      expect(signals[0]!.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(await read).toBe("failed");
      expect(signals[0]!.aborted).toBe(true);
    });
    it("a write is not given up on: whether it ran is not for a timer to decide", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const signals = hang();
      void api.POST("/auth/logout").catch(() => {});
      await vi.advanceTimersByTimeAsync(120_000);
      expect(signals[0]!.aborted).toBe(false);
    });
  });

  describe("what an error body may say", () => {
    it("takes a code and a message only when they are strings", async () => {
      mockApi({ "GET /users": () => json(500, { error: { code: { a: 1 }, message: ["x"] } }) });
      const e = await call(api.GET("/users")).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(ApiError);
      expect(e).toMatchObject({ status: 500, code: "error", message: "Request failed (500)" });
    });
    it("a 403 whose code is not a string is not the API's refusal", async () => {
      mockApi({ "GET /users": () => json(403, { error: { code: { a: 1 } } }) });
      const forbidden = renderHook(() => useForbidden());
      await api.GET("/users");
      expect(forbidden.result.current).toBe(false);
      setForbidden(false);
    });
  });

  describe("a 401", () => {
    const ended = () => renderHook(() => useSessionEnded());
    afterEach(() => setSessionEnded(false));
    it("while signed in says the session ended", async () => {
      mockApi({ "GET /users": () => apiError(401, "unauthenticated", "x") });
      queryClient.setQueryData(ME_KEY, meOf());
      const r = ended();
      await api.GET("/users");
      expect(r.result.current).toBe(true);
    });
    it("that arrives after the reader signed out does not", async () => {
      mockApi({ "GET /users": () => apiError(401, "unauthenticated", "x") });
      queryClient.setQueryData(ME_KEY, null);
      const r = ended();
      await api.GET("/users");
      expect(r.result.current).toBe(false);
    });
  });
});
