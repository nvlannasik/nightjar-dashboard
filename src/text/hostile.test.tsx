import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DigestBody, parseDigest } from "./digest";
import { Markdown } from "./markdown";
import { inlineMrkdwn } from "./mrkdwn";
import { Rca } from "../test/rca";
import { parseRca } from "./rca";
import { causeOf } from "../lib/titles";

// 200 KB lines built to make a backtracking pattern quadratic. A quadratic form takes tens of
// seconds here, so the limit is generous (a cold run on a busy Pi took 600 ms); each input runs
// once unmeasured first so that module loading and JIT warm-up are not what is timed.
const N = 200_000;
const SP = " ".repeat(N);
const LS = " "; // `.` stops at it; `[^\n]` does not
const LINES: Record<string, string> = {
  "a run of asterisks": "*".repeat(N),
  "a run of spaces": SP,
  " _a repeated": " _a".repeat(N / 3),
  "an unbolded Severity with asterisks": "Severity: " + "*".repeat(N),
  "spaces then U+2028": SP + LS,
  "<!date^1^ repeated": "<!date^1^".repeat(N / 9),
};

const timed = (run: () => void): number => {
  run();
  const t = performance.now();
  run();
  return performance.now() - t;
};
const under1s = (run: () => void) => expect(timed(run)).toBeLessThan(1000);

describe("hostile lines at 200 KB", () => {
  describe.each(Object.entries(LINES))("%s", (_name, line) => {
    it("parses and renders as an RCA field, a bullet, a verdict line and prose", () => {
      const raw = [
        "*Root Cause*", line, "", "*Evidence*", `• ${line} — b`, `*a:*${line}`, `Severity: ${line}`, `Confidence: ${line}`, `1. *a:* ${line}`,
      ].join("\n");
      under1s(() => parseRca(raw));
      under1s(() => render(<Rca text={raw} />).unmount());
    });
    it("renders through <Markdown>, as a paragraph, an item, a heading, a table row and a fence line", () => {
      const src = [line, "", `- ${line}`, `# ${line}`, `| ${line} | b |`, "|---|---|", `| ${line} | b |`, "", "```" + line.slice(0, 50), line, "```"].join("\n");
      under1s(() => render(<Markdown source={src} />).unmount());
    });
    it("parses and renders as a digest title, summary, note, bullet and sub", () => {
      const text = `*${line.slice(0, 1000)}*\n${line}\n\n*S* _(${line})_\n• ${line}\n↳ ${line}\n${line}`;
      under1s(() => render(<DigestBody digest={parseDigest(text)} />).unmount());
      under1s(() => parseDigest(line));
    });
    it("renders through inlineMrkdwn", () => {
      under1s(() => render(<div>{inlineMrkdwn(line)}</div>).unmount());
    });
  });
});

describe("a cause with 200,000 blank lines", () => {
  const gap = "\n".repeat(N);
  it.each([
    ["between two numbered steps", `*Root Cause*\n1. a${gap}2. b\n\n*Evidence*\n• a — b`],
    ["between a step and a paragraph", `*Root Cause*\n1. a${gap}Then it stopped.\n\n*Evidence*\n• a — b`],
  ])("%s is rendered in under a second", (_n, raw) => {
    under1s(() => render(<Rca text={raw} />).unmount());
  });
});

describe("200 KB before the first heading", () => {
  const page = (before: string) => `${before}\n*⚡ TL;DR*\nx\n\n*📍 Root Cause*\ny\n\n*📊 Evidence*\n• a — b`;
  it.each([
    ["lines of talk", "a talk line\n"],
    ["rule lines", "---\n"],
    ["one long line", "["],
  ])("%s is rendered in under a second", (_n, unit) => {
    under1s(() => render(<Rca text={page(unit.repeat(N / unit.length))} />).unmount());
  });
  // Marked-up lines make a node each, and a Pi spends seconds on 200 KB of them: what is checked is how the time grows (linear is
  // about 10 from 20 KB to 200 KB, quadratic about 100).
  it.each([
    ["severity-like lines", "🔴 → *🟠 Severity:* `High`\n"],
    ["brackets and asterisks", "*[RCA]*\n"],
  ])("%s grow linearly", { timeout: 120_000 }, (_n, unit) => {
    const run = (bytes: number) => { const raw = page(unit.repeat(Math.ceil(bytes / unit.length))); return timed(() => render(<Rca text={raw} />).unmount()); };
    expect(run(200_000) / Math.max(run(20_000), 1)).toBeLessThan(40);
  });
});

describe("the preview's cause of a hostile stored text", () => {
  it.each([["dots", ".".repeat(20_000)], ["dots and spaces", ". ".repeat(10_000)], ["steps", "1. a ".repeat(8_000)], ["e.g", "e.g. ".repeat(20_000)], ["many sentences", "a. ".repeat(40_000)]])("%s is cut first, and read in under a second", (_n, text) => {
    under1s(() => causeOf(text));
  });
});

describe("200,000 blank lines through Markdown", () => {
  const gap = "\n".repeat(N);
  it.each([
    ["inside a list", `- a${gap}- b`],
    ["between two paragraphs", `one${gap}two`],
  ])("%s are read in under a second", (_n, raw) => {
    under1s(() => render(<Markdown source={raw} />).unmount());
  });
});
