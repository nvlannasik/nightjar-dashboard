import type { UseQueryResult } from "@tanstack/react-query";
import type { components } from "../../api/schema";
import { analysisOf, type Part } from "../../text/RcaView";
import type { BlockProps } from "../../ui/block";
import { Page, Section, Split } from "../../ui/page";
import { Models } from "../overview/Models";
import { Fixes } from "./Fixes";
import { Happened } from "./Happened";
import { Harness } from "./Harness";
import { IncidentBlock } from "./IncidentBlock";
import { Pane, type Entry } from "./Pane";

type D = components["schemas"]["IncidentDetail"];

const section = (p: Part) => <Section key={p.id} id={p.id} title={p.title}>{p.node}</Section>;

/** The analysis in the model's own order with "What happened" after it, and then Evidence and Ruled out, which are what the rest rests on. */
export function Body({ d, now, block, harness, parts, ask }: {
  d: D; now: Date; ask?: React.ReactNode; block: BlockProps | null; harness: UseQueryResult<{ items: components["schemas"]["HarnessEvent"][] }> | null; parts: Part[];
}) {
  const before = parts.filter((p) => !p.late);
  const late = parts.filter((p) => p.late);
  const calls = d.usage.reduce((a, b) => a + b.calls, 0);
  const entries: Entry[] = [
    ...before, { id: "happened", title: "What happened" }, ...late,
    ...(d.remediations.length ? [{ id: "remediation", title: "Fixes", count: String(d.remediations.length) }] : []),
    ...(calls ? [{ id: "usage", title: "What each model used" }] : []),
    ...(harness ? [{ id: "harness", title: "What the harness did" }] : []),
  ].map(({ id, title, count }) => ({ id, title, count }));
  return (
    <Split side="right">
      <Page>
        <IncidentBlock block={block} />
        {before.map(section)}
        <Happened d={d} now={now} />
        {ask}
        {late.map(section)}
        <Fixes d={d} now={now} />
        {calls > 0 && <Models lines={d.usage} id="usage" />}
        {harness && <Harness query={harness} />}
      </Page>
      <Pane d={d} now={now} entries={entries} />
    </Split>
  );
}

/** The analysis's sections. A merged alert's text is the agent's own line about it, shown as it is. */
export function partsOf(rca: string, merged: boolean): { parts: Part[]; lede: string } {
  if (rca.trim() === "") return { parts: [], lede: "" };
  const a = analysisOf(rca);
  return merged ? { parts: a.parts.map((p) => ({ ...p, title: "The agent's note on this alert" })), lede: "" } : a;
}
