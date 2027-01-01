import { afterEach, describe, expect, it } from "vitest";
import { fmtAgo, fmtWhen, fmtWhenIn, fmtCompact, fmtDate, fmtDay, fmtDayShort, fmtDuration, fmtElapsed, fmtInt, fmtLatency, fmtUsd } from "./format";

// Ported from the TS dashboard's html.test.ts. The Z on fmtDate is load-bearing: these stamps
// sit beside kubectl and Loki output, and a bare "09:14" read from WIB is seven hours out.
describe("fmtDate", () => {
  it("is readable, marks its zone, and handles the missing case", () => {
    expect(fmtDate("2026-07-28T23:48:28.872Z")).toBe("2026-07-28 23:48Z");
    expect(fmtDate(null)).toBe("—");
    expect(fmtDate("not-a-date")).toBe("—");
  });
});

describe("fmtAgo", () => {
  const now = new Date("2026-08-24T12:00:00Z");
  it("says how long ago, in the largest unit that still carries information", () => {
    expect(fmtAgo("2026-08-24T11:59:30Z", now)).toBe("just now");
    expect(fmtAgo("2026-08-24T11:48:00Z", now)).toBe("12m ago");
    expect(fmtAgo("2026-08-24T07:00:00Z", now)).toBe("5h ago");
    expect(fmtAgo("2026-08-21T12:00:00Z", now)).toBe("3d ago");
    // past 30 days a count of days stops being readable: the date is shorter
    expect(fmtAgo("2026-05-01T09:14:00Z", now)).toBe("2026-05-01");
  });
  it("clamps a future timestamp rather than counting backwards", () => {
    expect(fmtAgo("2026-08-24T12:00:05Z", now)).toBe("just now");
  });
  it("has the same missing case as fmtDate", () => {
    expect(fmtAgo(null, now)).toBe("—");
    expect(fmtAgo("not-a-date", now)).toBe("—");
  });
});

describe("fmtDuration", () => {
  it("reads as time, in at most two units", () => {
    expect(fmtDuration(45_000)).toBe("45s");
    expect(fmtDuration(14 * 60_000)).toBe("14m");
    expect(fmtDuration(2 * 3_600_000 + 14 * 60_000)).toBe("2h 14m");
    expect(fmtDuration(3 * 86_400_000 + 5 * 3_600_000)).toBe("3d 5h");
    expect(fmtDuration(2 * 3_600_000)).toBe("2h"); // not "2h 0m"
  });
  it("keeps 'no data' and 'instant' apart", () => {
    expect(fmtDuration(null)).toBe("—");
    expect(fmtDuration(0)).toBe("0s");
  });
});

describe("fmtLatency", () => {
  it("keeps sub-second and sub-minute calls readable", () => {
    expect(fmtLatency(420)).toBe("420ms");
    expect(fmtLatency(4100)).toBe("4.1s");
    expect(fmtLatency(94_000)).toBe("1m 34s");
    expect(fmtLatency(null)).toBe("—");
    expect(fmtLatency(-1)).toBe("—");
  });
  it("rolls over a unit boundary instead of printing the old unit at its limit", () => {
    expect(fmtLatency(999.6)).toBe("1.0s");
    expect(fmtLatency(59_960)).toBe("1m 0s");
  });
});

describe("fmtInt", () => {
  it("groups thousands", () => {
    expect(fmtInt(1234567)).toBe("1,234,567");
    expect(fmtInt(0)).toBe("0");
  });
});

describe("fmtCompact", () => {
  it("abbreviates large counts and leaves small ones exact", () => {
    expect(fmtCompact(0)).toBe("0");
    expect(fmtCompact(9_999)).toBe("9,999");
    expect(fmtCompact(10_000)).toBe("10k");
    expect(fmtCompact(612_000)).toBe("612k");
    expect(fmtCompact(1_293_199)).toBe("1.29M");
    expect(fmtCompact(10_032_000)).toBe("10M");
    expect(fmtCompact(-1_500_000)).toBe("-1.5M");
    expect(fmtCompact(Number.NaN)).toBe("—");
  });
  it("rounds across a unit onto the next unit, never 1000k", () => {
    expect(fmtCompact(999_950)).toBe("1M");
    expect(fmtCompact(9_999.6)).toBe("10k");
  });
});

describe("fmtUsd", () => {
  it("never shows a sub-cent cost as a free $0.00", () => {
    expect(fmtUsd(1.214)).toBe("$1.21");
    expect(fmtUsd(0.003)).toBe("<$0.01");
    expect(fmtUsd(0)).toBe("$0.00");
    expect(fmtUsd(Number.NaN)).toBe("—");
  });
});

describe("fmtDay", () => {
  it("reads a calendar day, and shows an impossible one as it came", () => {
    expect(fmtDay("2026-12-22")).toBe("Tue 22 Dec 2026");
    expect(fmtDay("2026-02-31")).toBe("2026-02-31");
    expect(fmtDay("2026-13-01")).toBe("2026-13-01");
    expect(fmtDay("tomorrow")).toBe("tomorrow");
  });
});

describe("fmtElapsed", () => {
  it("names the largest unit, in the singular for one", () => {
    expect([0, 1000, 12_000, 59_999, 60_000, 179_000, 3_600_000, 3 * 3_600_000, 86_400_000, 2 * 86_400_000].map(fmtElapsed))
      .toEqual(["0 seconds", "1 second", "12 seconds", "59 seconds", "1 minute", "2 minutes", "1 hour", "3 hours", "1 day", "2 days"]);
    expect(fmtElapsed(-5)).toBe("0 seconds");
  });
});

describe("fmtWhen", () => {
  const TZ = process.env.TZ;
  afterEach(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });
  const now = new Date("2026-12-22T09:00:00Z");
  it("writes the moment out in the reader's zone and calendar", () => {
    process.env.TZ = "UTC";
    expect(fmtWhen("2026-12-22T08:12:00Z", now)).toBe("Today, 08:12");
    expect(fmtWhen("2026-12-21T08:12:00Z", now)).toBe("Yesterday, 08:12");
    expect(fmtWhen("2026-12-09T08:12:00Z", now)).toBe("Dec 9, 08:12");
    expect(fmtWhen("2025-12-21T08:12:00Z", now)).toBe("Dec 21, 2025, 08:12");
  });
  it("the day is the reader's: 20:00 UTC is already tomorrow in Jakarta", () => {
    process.env.TZ = "Asia/Jakarta";
    expect(fmtWhen("2026-12-21T20:00:00Z", now)).toBe("Today, 03:00");
    process.env.TZ = "America/Los_Angeles";
    expect(fmtWhen("2026-12-22T03:00:00Z", now)).toBe("Yesterday, 19:00");
  });
  it("a moment that cannot be read is a dash", () => {
    expect(fmtWhen(null, now)).toBe("—");
    expect(fmtWhen("nope", now)).toBe("—");
  });
});

describe("fmtWhenIn", () => {
  it("is the same moment for the middle of a sentence", () => {
    process.env.TZ = "UTC";
    const now = new Date("2026-12-22T09:00:00Z");
    expect(["2026-12-22T06:14:00Z", "2026-12-21T17:02:00Z", "2026-12-09T08:12:00Z", "2025-12-21T08:12:00Z", null].map((t) => fmtWhenIn(t, now)))
      .toEqual(["today at 06:14", "yesterday at 17:02", "Dec 9 at 08:12", "Dec 21, 2025 at 08:12", "—"]);
  });
});

describe("fmtDayShort", () => {
  it("a calendar day is the same for every reader; what is not a day is returned as it came", () => {
    expect(fmtDayShort("2026-12-06")).toBe("Dec 6");
    expect(fmtDayShort("2026-02-31")).toBe("2026-02-31");
    expect(fmtDayShort("soon")).toBe("soon");
  });
});
