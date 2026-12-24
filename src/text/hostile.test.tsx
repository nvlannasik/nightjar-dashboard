import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DigestBody, parseDigest } from "./digest";
import { Markdown } from "./markdown";
import { incidentSummary, inlineMrkdwn } from "./mrkdwn";
import { Rca } from "../test/rca";
import { parseRca } from "./rca";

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
    it("renders through inlineMrkdwn and incidentSummary", () => {
      under1s(() => render(<div>{inlineMrkdwn(line)}{incidentSummary(`1. ${line}`)}{incidentSummary(line)}</div>).unmount());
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
