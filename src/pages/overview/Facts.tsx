import { memo, type ReactNode } from "react";
import { Link } from "react-router";
import type { components } from "../../api/schema";
import { fmtCompact, fmtDuration, fmtInt, fmtUsd } from "../../lib/format";
import { FactStrip } from "../../ui/figures";
import { costOf, heldShare, resolvedShare, resolveTime, running, tokensOf } from "./model";

type O = components["schemas"]["Overview"];
type Fact = Parameters<typeof FactStrip>[0]["facts"][number];

const points = (n: number) => `${fmtInt(n)} ${n === 1 ? "point" : "points"}`;
const pct = (n: number, d: number) => Math.round((n / d) * 100);

// A figure without a base is a dash with its reason, never a 0: the share of nothing, the mean of nothing.
function resolved(o: O): Fact {
  const line = running(o.series, o.range, resolvedShare);
  if (!o.total) return { name: "Resolved", value: "—", change: "no incidents", line, tone: "leaf" };
  const now = pct(o.resolved, o.total);
  const before = o.previous.total ? pct(o.previous.total - o.previous.open, o.previous.total) : null;
  const diff = before === null ? 0 : now - before;
  return {
    name: "Resolved", value: `${now}%`, line, tone: "leaf",
    ...(before === null ? {} : diff === 0 ? { change: "as before" } : { change: `${diff > 0 ? "up" : "down"} ${points(Math.abs(diff))}`, way: diff > 0 ? "better" : "worse" } as const),
  };
}

function toResolve(o: O): Fact {
  const line = running(o.series, o.range, resolveTime);
  if (o.mttr_ms === null) return { name: "Time to resolve", value: "—", change: "none resolved", line };
  const before = o.previous.mttr_ms;
  // A difference under half a second is no difference: "0s faster" says nothing.
  const diff = before === null ? 0 : Math.round((o.mttr_ms - before) / 1000) * 1000;
  return {
    name: "Time to resolve", value: fmtDuration(o.mttr_ms), line,
    ...(before === null ? {} : diff === 0 ? { change: "as before" } : { change: `${fmtDuration(Math.abs(diff))} ${diff < 0 ? "faster" : "slower"}`, way: diff < 0 ? "better" : "worse" } as const),
  };
}

// The first word that applies: a fix that made things worse outranks the checks still running.
function heldWord(o: O, concluded: number): { change?: ReactNode; way?: "worse" } {
  const { worse, pending, inconclusive } = o.verdicts;
  if (concluded === 0) {
    if (pending > 0) return { change: `${fmtInt(pending)} being checked` };
    if (inconclusive > 0) return { change: `${fmtInt(inconclusive)} without a verdict` };
    return { change: o.remediations.succeeded + o.remediations.failed === 0 ? "none tried" : "none concluded" };
  }
  if (worse > 0) return { change: <Link to="/incidents?verdict=worse">{fmtInt(worse)} made it worse</Link>, way: "worse" };
  if (pending > 0) return { change: `${fmtInt(pending)} being checked` };
  if (inconclusive > 0) return { change: `${fmtInt(inconclusive)} without a verdict` };
  return {};
}

function held(o: O): Fact {
  const { recovered, unchanged, worse } = o.verdicts;
  const concluded = recovered + unchanged + worse;
  const line = running(o.series, o.range, heldShare);
  return { name: "Fixes that held", value: concluded ? `${fmtInt(recovered)} of ${fmtInt(concluded)}` : "—", line, ...heldWord(o, concluded) };
}

function cost(o: O): Fact {
  const t = o.tokens;
  const tokens = t.input + t.output;
  if (t.calls === 0) return { name: "Model cost", value: "—", change: "no model calls" };
  const priced = o.series.flatMap((p) => (p.cost_usd === null ? [] : [p.cost_usd]));
  // No price at all: the fact is the tokens, and says so, instead of a $0.00 that reads as free.
  if (priced.length === 0) return { name: "Tokens", value: fmtCompact(tokens), change: `in ${fmtInt(t.calls)} calls`, line: tokensOf(o.series) };
  return { name: "Model cost", value: fmtUsd(priced.reduce((a, b) => a + b, 0)), change: `${fmtCompact(tokens)} tokens`, line: costOf(o.series) };
}

/** Four facts of the window, each with how it moved against the window before and its line. */
export const Facts = memo(({ o }: { o: O }) => <FactStrip facts={[resolved(o), toResolve(o), held(o), cost(o)]} />);
