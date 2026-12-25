import type { components } from "../../api/schema";
import { fmtInt } from "../../lib/format";
import type { Fill } from "../../ui/meter";

type Ctx = components["schemas"]["AgentContext"];
type Backend = components["schemas"]["BackendBudget"];

/** What a backend with no model named is given on the wire. */
export const NO_MODEL = "—";

/** The tool list could not be read: the tools' share is 0 on the wire and every room left is too high by it. */
export const toolsUnknown = (c: Ctx): boolean => c.tools_error !== null;

/** The sentence at the top, and what stands under it. No figure of room left rests on tools that were not read. */
export function headline(c: Ctx): { title: string; lede: string } {
  if (toolsUnknown(c)) {
    return {
      title: "How much room the agent has left for evidence is not known",
      lede: `The tool list could not be read (${c.tools_error}), so the tools' share of the window is not known and no figure of room left is shown. The rules and the room kept for the answer are counted.`,
    };
  }
  const who = c.effective.backend ? `With ${c.effective.backend}` : "With the smallest window";
  const left = c.effective.available;
  const lede = "Every investigation is built to fit the smallest window and to keep room for the longest answer any backend may give. The rules, the tools and that room are taken off first.";
  if (left > 0) return { title: `${who} the agent has ${fmtInt(left)} tokens left for evidence`, lede };
  return { title: `${who} the agent has no room left for evidence${left < 0 ? `: it is ${fmtInt(-left)} tokens over` : ""}`, lede };
}

/** One backend's room left, in words; `bad` when there is none. Null when the tools were not read. */
export function roomWords(b: Backend, known: boolean): { text: string; bad: boolean } {
  if (!known) return { text: "room left for evidence not known", bad: false };
  if (b.available > 0) return { text: `${fmtInt(b.available)} left for evidence`, bad: false };
  return { text: `no room left for evidence${b.available < 0 ? `: ${fmtInt(-b.available)} over` : ""}`, bad: true };
}

/** The figures of one window in words, so that the bar is for the eye only. */
export const shareWords = (b: Backend, known: boolean): string =>
  `Rules ${fmtInt(b.core)}, ${known ? `tools ${fmtInt(b.tools)}` : "tools not known"}, kept for the answer ${fmtInt(b.reserve)}.`;

/** The parts of one window's bar. A window that is over fills the bar with what is taken; with tools unknown the rest stays open, not hatched. */
export function barOf(b: Backend, known: boolean): { fill: Fill; pct: number }[] {
  const taken: { fill: Fill; n: number }[] = [{ fill: "c1", n: b.core }, { fill: "c2", n: known ? b.tools : 0 }, { fill: "c3", n: b.reserve }];
  const free = known ? Math.max(0, b.available) : 0;
  const total = Math.max(b.window, taken.reduce((s, p) => s + p.n, 0) + free);
  if (total <= 0) return [];
  return [...taken, { fill: "free" as Fill, n: free }].filter((p) => p.n > 0).map((p) => ({ fill: p.fill, pct: (p.n / total) * 100 }));
}

const PLAIN = /^[\w -]+(\|[\w -]+)*$/;
/** A pattern that is only words to choose between, said as those words; any other pattern is null (it is shown as written). */
export const whenWords = (when: string): string | null => (PLAIN.test(when) ? when.split("|").join(", ") : null);

const MODES: Record<string, string> = { "mode:alert": "for every alert investigation", "mode:postmortem": "for a postmortem draft" };
/** A playbook loaded by the kind of run, said in words when its pattern is exactly that; any other pattern is null. */
export const modeWords = (when: string): string | null => MODES[when] ?? null;

/** What the headline's figure keeps for the longest answer any backend may give, when this backend's own bar keeps less. Null when they agree. */
export const sharedReserve = (c: Ctx, b: Backend): number | null => {
  const most = Math.max(...c.backends.map((x) => x.reserve));
  return b.name === c.effective.backend && most !== b.reserve ? most : null;
};
