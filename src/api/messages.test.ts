import { describe as suite, expect, it } from "vitest";
import { ApiError } from "./client";
import { describe } from "./messages";

const e = (status: number, code: string, message: string, ra?: number) => new ApiError(status, code, message, ra);

suite("error copy", () => {
  it("maps known codes to UI sentences, not the API's message", () => {
    expect(describe(e(409, "last_admin", "last_admin"))).toBe("At least one active admin must remain.");
    expect(describe(e(409, "username_taken", "x"))).toBe("That username is already taken.");
    expect(describe(e(429, "throttled", "x", 7))).toBe("Too many attempts, try again in 7 s.");
    expect(describe(e(503, "busy", "x", 1))).toBe("The server is busy, try again in 1 s.");
    expect(describe(e(401, "invalid_credentials", "x"))).toBe("Wrong username or password.");
  });
  it("falls back to the API message with a capital letter for an unknown code", () => {
    expect(describe(e(500, "weird", "something odd happened"))).toBe("Something odd happened");
  });
  it("a caller can override a code", () => {
    expect(describe(e(401, "invalid_credentials", "x"), { invalid_credentials: "Mine." })).toBe("Mine.");
  });
  it("a non-API failure says the agent is unreachable", () => {
    expect(describe(new TypeError("fetch failed"))).toBe("Cannot reach the agent.");
  });
});
