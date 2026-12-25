import type { components } from "../../api/schema";
import { fmtDay } from "../../lib/format";
import { MAX_BLOCKS, Perch, type Unit } from "../../ui/scene";

/** A check's days as blocks on a branch, one block for each decision, no bird: the picture is about one thing and not about today. */
export function Days({ daily, what }: { daily: components["schemas"]["GateDay"][]; what: string }) {
  const top = daily.reduce((m, d) => (d.count > m.count ? d : m), { day: "", count: 0 });
  const label = top.count > 0 ? `${what} per day over ${daily.length} days. The most was ${top.count} on ${fmtDay(top.day)}.` : `${what} per day over ${daily.length} days: none.`;
  const units: Unit[] = daily.map((d) => ({ key: d.day, blocks: Array<"plain">(Math.max(0, d.count)).fill("plain"), tip: `${fmtDay(d.day)}: ${d.count}${d.count > MAX_BLOCKS ? `, and only ${MAX_BLOCKS} are drawn` : ""}`, label: "" }));
  return <Perch units={units} label={label} low />;
}
