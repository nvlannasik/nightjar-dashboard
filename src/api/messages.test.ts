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
  it("502, 504 and a 503 with no API code say the agent is not reachable", () => {
    const want = "The agent is not reachable right now. Try again in a minute.";
    // nginx's own pages carry no API code: client.ts names those "error".
    for (const status of [502, 503, 504]) expect(describe(e(status, "error", `Request failed (${status})`))).toBe(want);
  });
  it("a cluster that does not answer gives the agent's reason as it is written, its name not capitalised", () => {
    expect(describe(e(503, "cluster_unreachable", "stg did not answer within 10s"))).toBe("The agent could not read it: stg did not answer within 10s");
  });

  it("the API's own 503 unavailable means the agent answered and could not read a source", () => {
    expect(describe(e(503, "unavailable", "try again shortly"))).toBe("The agent is running but could not read this. Try again in a minute.");
  });
  it("a 403 without the API's error is something in front of the agent", () => {
    expect(describe(e(403, "error", "Request failed (403)"))).toBe("Something in front of the agent refused this request. Reload the page.");
  });
  it("a 503 the API explains keeps its explanation", () => {
    expect(describe(e(503, "no_database", "the dashboard API needs Postgres"))).toBe("The dashboard API needs Postgres");
  });
  it("413 has its own sentence, from the agent or from nginx", () => {
    const want = "That is too long to send. Shorten it and try again.";
    expect(describe(e(413, "too_large", "the request body is over 16 KiB"))).toBe(want);
    expect(describe(e(413, "error", "Request failed (413)"))).toBe(want);
  });
  it("invalid_username states the rule", () => {
    expect(describe(e(422, "invalid_username", "x"))).toBe(
      "A username is 3–32 characters: lower-case letters, digits, “.”, “_” or “-”, starting with a letter or digit.",
    );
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
