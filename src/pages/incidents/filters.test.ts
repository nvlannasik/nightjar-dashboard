import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pageWindow, parseFilters, toApi, toSearch } from "./filters";

const f = (qs: string) => parseFilters(new URLSearchParams(qs));

describe("parseFilters", () => {
  it("an empty query string yields the defaults", () => {
    expect(f("")).toEqual({ from: null, to: null, alertname: null, namespace: null, severity: null, resolved: null, verdict: null, cluster: null, cause: null, q: null, page: 1 });
  });
  it("reads each filter into its field", () => {
    const r = f("alertname=KubePodCrashLooping&namespace=prod&severity=critical&resolved=true&cluster=stg&verdict=worse");
    expect(r).toMatchObject({ alertname: "KubePodCrashLooping", namespace: "prod", severity: "critical", resolved: true, cluster: "stg", verdict: "worse" });
  });
  it("resolved tells false from absent, and reads either case", () => {
    expect(f("resolved=false").resolved).toBe(false);
    expect(f("").resolved).toBeNull();
    expect(f("resolved=").resolved).toBeNull();
    for (const v of ["true", "TRUE", "True", "1", "yes", "YES"]) expect(f(`resolved=${v}`).resolved).toBe(true);
    for (const v of ["false", "FALSE", "False", "0", "no", "NO"]) expect(f(`resolved=${v}`).resolved).toBe(false);
  });
  it("an unrecognised resolved is no filter, never a false that contradicts the link", () => {
    for (const v of ["maybe", "1.0", "unknown"]) expect(f(`resolved=${v}`).resolved).toBeNull();
  });
  it("the page size cannot be set from the URL", () => {
    expect(Object.keys(f("pageSize=500"))).toEqual(Object.keys(f("")));
  });
  it("page is at least 1 and bounded", () => {
    expect(f("page=0").page).toBe(1);
    expect(f("page=-3").page).toBe(1);
    expect(f("page=abc").page).toBe(1);
    expect(f("page=7").page).toBe(7);
    expect(f("page=999999999999999999999").page).toBe(1_000_000);
    expect(f("page=-999999999").page).toBe(1);
  });
  it("a date is a real calendar day; anything else is dropped", () => {
    expect(f("from=2026-07-01").from).toBe("2026-07-01");
    for (const v of ["not-a-date", "2026-02-30", "2026-13-01", "2026-7-1", "2026-07-01T10:00:00Z", ""]) expect(f(`from=${v}`).from).toBeNull();
    expect(f("to=2026-02-29").to).toBeNull();
    expect(f("to=2028-02-29").to).toBe("2028-02-29");
  });
  it("blank values are absent", () => {
    const r = f("alertname=&namespace=%20%20");
    expect(r.alertname).toBeNull();
    expect(r.namespace).toBeNull();
  });
  it("string filters lose the control characters Postgres rejects", () => {
    const p = new URLSearchParams();
    p.set("namespace", "\x00abc");
    p.set("alertname", "foo\x01bar\x1Fbaz");
    expect(parseFilters(p)).toMatchObject({ namespace: "abc", alertname: "foobarbaz" });
  });
  it("a verdict outside the four, or a cluster that cannot be one, is no filter", () => {
    expect(f("verdict=bad").verdict).toBeNull();
    expect(f("cluster=Dev%20X").cluster).toBeNull();
    expect(f("cluster=dev-2").cluster).toBe("dev-2");
  });
  it("q is trimmed, loses control characters and stops at 100 characters", () => {
    expect(f("q=%20etcd%20").q).toBe("etcd");
    expect(f("q=%20").q).toBeNull();
    expect(f("q=a%00b%1Fc").q).toBe("abc");
    expect(f(`q=${"x".repeat(150)}`).q).toBe("x".repeat(100));
    expect(f(`q=${"x".repeat(99)}%20%20y`).q).toBe("x".repeat(99));
  });
  it("severity is kept whatever it is: the select must show a value the options do not list", () => {
    expect(f("severity=high").severity).toBe("high");
  });
});

describe("toSearch", () => {
  it("leaves out page 1 and every empty value", () => {
    expect(toSearch(f(""))).toBe("");
    expect(toSearch(f("page=1&namespace="))).toBe("");
  });
  it("writes the page's own names and round-trips", () => {
    const qs = "from=2026-12-01&to=2026-12-20&alertname=PodCrashLooping&namespace=shop&severity=critical&resolved=false&verdict=worse&cluster=stg&q=etcd&page=3";
    expect(new URLSearchParams(toSearch(f(qs)))).toEqual(new URLSearchParams(qs));
    expect(f(toSearch(f(qs)))).toEqual(f(qs));
  });
});

describe("toApi", () => {
  const TZ = process.env.TZ;
  beforeAll(() => { process.env.TZ = "Asia/Jakarta"; });
  afterAll(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });

  it("no filters ask for what the Overview asks for", () => {
    expect(toApi(f(""))).toEqual({});
  });
  it("a day is the reader's own midnight to the next one, half-open, so `to` includes its day", () => {
    expect(toApi(f("from=2026-12-20&to=2026-12-20"))).toEqual({ from: "2026-12-19T17:00:00Z", to: "2026-12-20T17:00:00Z" });
  });
  it("a day that does not exist is not asked for", () => {
    expect(toApi(f("from=2026-02-30&to=2026-12-20"))).toEqual({ to: "2026-12-20T17:00:00Z" });
  });
  it("resolved becomes the API's state, and the rest keep their values", () => {
    expect(toApi(f("resolved=TRUE")).state).toBe("resolved");
    expect(toApi(f("resolved=false")).state).toBe("open");
    expect(toApi(f("resolved=maybe")).state).toBeUndefined();
    expect(toApi(f("alertname=A&namespace=n&severity=unknown&verdict=worse&cluster=dev&q=etcd&page=4"))).toEqual(
      { alertname: "A", namespace: "n", severity: "unknown", verdict: "worse", cluster: "dev", q: "etcd", page: 4 });
  });
});

describe("toApi in a zone that changes its clock", () => {
  const TZ = process.env.TZ;
  beforeAll(() => { process.env.TZ = "America/New_York"; });
  afterAll(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });
  const day = (d: string) => toApi(f(`from=${d}&to=${d}`));

  it("the day the clocks go forward is 23 hours", () => {
    expect(day("2026-03-08")).toEqual({ from: "2026-03-08T05:00:00Z", to: "2026-03-09T04:00:00Z" });
  });
  it("the day they go back is 25 hours", () => {
    expect(day("2026-11-01")).toEqual({ from: "2026-11-01T04:00:00Z", to: "2026-11-02T05:00:00Z" });
  });
  it("the last day of a month, a leap-less February and a year ends at the next local midnight", () => {
    expect(day("2026-01-31").to).toBe("2026-02-01T05:00:00Z");
    expect(day("2026-02-28").to).toBe("2026-03-01T05:00:00Z");
    expect(day("2026-12-31").to).toBe("2027-01-01T05:00:00Z");
  });
});

describe("pageWindow", () => {
  it("keeps both ends and the neighbours of where you are", () => {
    expect(pageWindow(6, 26)).toEqual([1, null, 4, 5, 6, 7, 8, null, 26]);
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 1)).toEqual([1]);
  });
  it("prints a lone hidden page instead of eliding it", () => {
    expect(pageWindow(4, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(4, 9)).toEqual([1, 2, 3, 4, 5, 6, null, 9]);
  });
});

describe("the cause filter", () => {
  it("holds only a number, and what is not one is no filter", () => {
    expect(f("cause=7").cause).toBe(7);
    for (const bad of ["", "0", "-3", "abc", "7x", "1.5", "99999999999999999999", "%207"]) expect(f(`cause=${bad}`).cause, bad).toBe(bad === "%207" ? 7 : null);
  });
  it("goes into the address and into the API's query, and nothing else of it", () => {
    expect(toSearch(f("cause=7&page=2"))).toBe("cause=7&page=2");
    expect(toSearch(f("cause=abc"))).toBe("");
    expect(toApi(f("cause=7"))).toEqual({ cause: 7 });
  });
});
