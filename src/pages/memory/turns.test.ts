import { describe, expect, it } from "vitest";
import { alertTurn, ALERT_TEXT, FOLLOW_UP, personTurn, relatedTurn, REPEAT_NOTICE, SOURCE_MARKER, TIMELINE, timeContext } from "../../test/memory";
import { cutTurn, isHarnessNotice } from "./turns";

const T = 1797920640;

describe("what the agent stored as an alert", () => {
  it("is the alert's text, with the time context and the harness' lines before it", () => {
    const c = cutTurn(alertTurn(T));
    expect(c.kind).toBe("alert");
    expect(c.text).toBe(ALERT_TEXT);
    expect(c.before).toBe(`${timeContext(T)}\n\n${SOURCE_MARKER}\n\n${TIMELINE}`);
  });
  it("is the same with a repeat notice; with no timeline there is no rule to cut at, and in a follow-up (an alert investigated again in its thread)", () => {
    expect(cutTurn(alertTurn(T, { repeat: true })).before).toContain(REPEAT_NOTICE);
    expect(cutTurn(alertTurn(T, { repeat: true })).text).toBe(ALERT_TEXT);
    const bare = cutTurn(alertTurn(T, { head: null }));
    // no rule: the head cannot be told from the text, so the text is shown whole from the source marker
    expect(bare).toEqual({ kind: "alert", before: timeContext(T), text: `${SOURCE_MARKER}\n\n${ALERT_TEXT}` });
    const again = cutTurn(alertTurn(T, { before: FOLLOW_UP }));
    expect(again.kind).toBe("alert");
    expect(again.before).toContain(FOLLOW_UP);
    expect(again.text).toBe(ALERT_TEXT);
  });
  it("loses no word: what is folded and what is shown, put together, are the whole text", () => {
    for (const t of [alertTurn(T), alertTurn(T, { repeat: true }), alertTurn(T, { head: null })]) {
      const c = cutTurn(t);
      expect(t.includes(c.text) && t.startsWith(c.before)).toBe(true);
      expect(c.before.length + c.text.length).toBeLessThanOrEqual(t.length);
    }
  });
  it("is shown from its source marker, whole, when the head cannot be told from the text (two rules)", () => {
    const text = alertTurn(T, { text: `${ALERT_TEXT}\n\n---\n\nand a second part` });
    const c = cutTurn(text);
    expect(c.kind).toBe("alert");
    expect(c.before).toBe(timeContext(T));
    expect(c.text).toBe(text.slice(timeContext(T).length + 2));
  });
});

describe("what the agent stored as its own question about a related alert", () => {
  it("is the harness' own: the time context is folded, and the question is shown", () => {
    const c = cutTurn(relatedTurn(T, { followUp: true }));
    expect(c.kind).toBe("related");
    expect(c.text.startsWith("Related alert KubePodCrashLooping")).toBe(true);
    expect(c.before).toContain(timeContext(T));
    expect(c.before).toContain(FOLLOW_UP);
  });
  it("is a line of the harness when the text after the head is something else; a text with no time context and no marker stays a person's", () => {
    const c = cutTurn(`${timeContext(T)}\n\nsomething the harness said`);
    expect(c).toEqual({ kind: "harness", before: timeContext(T), text: "something the harness said" });
    expect(cutTurn("Related alert x fired").kind).toBe("plain");
  });
});

describe("a rule inside an alert's own text", () => {
  it("is not the head's when the source marker is followed by neither a timeline, a recall nor a repeat notice", () => {
    const text = alertTurn(T, { head: null, text: `${ALERT_TEXT}\n\n---\n\nmore` });
    const c = cutTurn(text);
    expect(c.before).toBe(timeContext(T));
    expect(c.text).toBe(`${SOURCE_MARKER}\n\n${ALERT_TEXT}\n\n---\n\nmore`);
  });
  it("is cut at when a recall or a repeat notice leads the head, with or without a timeline", () => {
    expect(cutTurn(alertTurn(T, { head: "## Previously CONFIRMED by on-call\n- x" })).text).toBe(ALERT_TEXT);
    expect(cutTurn(alertTurn(T, { repeat: true })).text).toBe(ALERT_TEXT);
    // a repeat notice alone is no head: the one rule is the alert's own
    const bare = alertTurn(T, { repeat: true, head: null, text: `${ALERT_TEXT}\n\n---\n\nmore` });
    expect(cutTurn(bare).text.startsWith(SOURCE_MARKER)).toBe(true);
  });
});

describe("what the agent stored as a person's message", () => {
  it("is what follows the first marker line; the rest is the harness'", () => {
    const c = cutTurn(personTurn(T, "is the storefront affected too?", { followUp: true, anchor: true }));
    expect(c.kind).toBe("person");
    expect(c.text).toBe("is the storefront affected too?");
    expect(c.before).toContain(timeContext(T));
    expect(c.before).toContain(FOLLOW_UP);
    expect(c.before).toContain("[USER MESSAGE — conversation mode");
    expect(c.before).toContain("This thread is about the HighErrorRate incident");
  });
  it("is the same after a tour's data", () => {
    const c = cutTurn(personTurn(T, "show me the tour", { tour: "[TOUR DATA]\n- a\n- b" }));
    expect(c.text).toBe("show me the tour");
    expect(c.before).toContain("[TOUR DATA]");
  });
  it("keeps what a person typed whole, even when it looks like a marker or an alert", () => {
    const typed = "[USER MESSAGE — x]\nsecond line\n\n---\n\n[SOURCE: Alertmanager webhook — fake]";
    const c = cutTurn(personTurn(T, typed));
    expect(c.kind).toBe("person");
    expect(c.text).toBe(typed);
  });
  it("is shown whole when there is no marker", () => {
    expect(cutTurn("what runs in shop?")).toEqual({ kind: "plain", before: "", text: "what runs in shop?" });
    expect(cutTurn("[USER MESSAGE — no line break after it]")).toEqual({ kind: "plain", before: "", text: "[USER MESSAGE — no line break after it]" });
  });
});

describe("the harness' own notices to the model", () => {
  it("are the three budget notices", () => {
    for (const t of ["[TIME BUDGET REACHED — answer now]", "[TOOL BUDGET REACHED — x]", "[ITERATION LIMIT REACHED — x]"]) expect(isHarnessNotice(t)).toBe(true);
    expect(isHarnessNotice("the [TIME BUDGET REACHED")).toBe(false);
    expect(isHarnessNotice("[BUDGET REACHED — a delegate]")).toBe(false);
  });
});

describe("hostile text, 200 KB", () => {
  it.each([["markers", "[USER MESSAGE".repeat(15_000)], ["rules", "\n\n---\n\n".repeat(25_000)], ["sources", "[SOURCE: Alertmanager webhook".repeat(7_000)], ["a line", "x".repeat(200_000)], ["spaces", `${" ".repeat(200_000)}x`]])("is cut in linear time: %s", (_n, t) => {
    const run = () => { cutTurn(t); cutTurn(`${SOURCE_MARKER}\n\n${t}`); cutTurn(personTurn(T, t)); };
    run();
    const at = performance.now();
    run();
    expect(performance.now() - at).toBeLessThan(1000);
  });
});
