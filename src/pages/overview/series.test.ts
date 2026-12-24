import { afterEach, describe, expect, it } from "vitest";
import { bucketLabel, parseRange } from "./series";

const TZ = process.env.TZ;
afterEach(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });

describe("bucketLabel", () => {
  // Since the API takes the reader's zone (tz), a day's `at` is the instant the reader's day begins: it is read in
  // that zone. The old test pinned the UTC date because every reader then shared one series of UTC days.
  it("a day is the reader's own: the instant their day begins reads as that day in their zone", () => {
    process.env.TZ = "Asia/Jakarta";
    expect(bucketLabel("2026-12-08T17:00:00Z", "day")).toBe("Dec 9");
    process.env.TZ = "America/Los_Angeles";
    expect(bucketLabel("2026-12-09T08:00:00Z", "day")).toBe("Dec 9");
    process.env.TZ = "UTC";
    expect(bucketLabel("2026-12-09T00:00:00Z", "day")).toBe("Dec 9");
  });
  it("an hour is the reader's own", () => {
    process.env.TZ = "Asia/Jakarta";
    expect(bucketLabel("2026-12-22T00:00:00Z", "hour")).toBe("07:00");
    process.env.TZ = "America/Los_Angeles";
    expect(bucketLabel("2026-12-22T00:00:00Z", "hour")).toBe("16:00");
  });
  it("keeps the minutes where the zone has them", () => {
    process.env.TZ = "Asia/Kolkata";
    expect(bucketLabel("2026-12-22T09:00:00Z", "hour")).toBe("14:30");
  });
  it("an unreadable instant is a dash, not Invalid Date", () => {
    expect(bucketLabel("nope", "day")).toBe("—");
  });
});

describe("parseRange", () => {
  it("takes the three, loosely, and falls back to 30d for anything else", () => {
    expect(parseRange(" 7D ")).toBe("7d");
    expect(parseRange("24h")).toBe("24h");
    for (const v of ["90d", "", null, "constructor", "__proto__"]) expect(parseRange(v)).toBe("30d");
  });
});
