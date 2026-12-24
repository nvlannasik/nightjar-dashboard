import type { components } from "../../api/schema";
import { fmtInt, fmtOpen } from "../../lib/format";
import { count } from "../../lib/words";
import type { Filters } from "./filters";
import { chipsOf } from "./suggest";

type Page = components["schemas"]["IncidentPage"];
type Open = components["schemas"]["OpenCount"];

/** What the list says first, in words, and under it what it could not find out. `open` is the count of all that is open: `null` when it could not be read, `undefined` while it is not there yet. */
export function headline(f: Filters, p: Page, open: Open | null | undefined, now: Date): { title: string; lede?: string } {
  const filtered = chipsOf(f, now).length > 0;
  // 5,000 and more is "5,000+"; up to ten a word, above it digits (as the Overview says it).
  const n = p.capped ? `${fmtInt(p.total)}+` : count(p.total);
  const noun = p.total === 1 && !p.capped ? "incident" : "incidents";
  const is = p.total === 1 && !p.capped ? "is" : "are";
  if (filtered) return { title: p.total === 0 ? "No incident matches" : `${n} ${noun} ${noun === "incident" ? "matches" : "match"}` };
  if (f.resolved === false) return { title: p.total === 0 ? "Nothing is open" : `${n} ${noun} ${is} open` };
  if (f.resolved === true) return { title: p.total === 0 ? "Nothing is resolved" : `${n} ${noun} ${is} resolved` };
  if (p.total === 0) return { title: "No incidents yet", lede: "The agent posts here once it has investigated its first alert." };
  if (!open) return { title: `${n} ${noun}`, lede: open === null ? "How many are open could not be read." : undefined };
  const words = open.capped ? fmtOpen(open) : open.count === 0 ? "none" : count(open.count).toLowerCase();
  return { title: `${n} ${noun}, ${words} of them open` };
}
