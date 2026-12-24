import type { components } from "../api/schema";
type Progress = components["schemas"]["Progress"];
// The mark of one place on the track; ui/status.tsx draws it.
export type Step = "done" | "needs" | "working" | "failed" | "held" | "none" | "todo";
export type ProgressKind = "needs" | "working" | "held" | "cleared" | "none" | "failed";
export type ProgressView = { steps: [Step, Step, Step, Step]; words: string; kind: ProgressKind };

const view = (steps: [Step, Step, Step, Step], words: string, kind: ProgressKind): ProgressView => ({ steps, words, kind });
const MINUTE = 60_000;

// How far an incident is, in the four places a row has room for: fired, cause, fix, checked.
export function progressView(p: Progress, now: Date): ProgressView {
  const at = p.until ? new Date(p.until).getTime() : NaN;
  // A time that cannot be read is like none.
  const left = Number.isFinite(at) ? at - now.getTime() : null;
  switch (p.stage) {
    // The agent refuses an approval after its window: past it, nobody can say yes, so it is no fix.
    case "needs_you": return left !== null && left <= 0 ? progressView({ stage: "no_fix", until: null }, now) : view(["done", "done", "needs", "todo"], "Needs you", "needs");
    case "applying": return view(["done", "done", "working", "todo"], "Applying the fix", "working");
    case "checking": return view(["done", "done", "working", "todo"], checking(left), "working");
    case "not_held": return view(["done", "done", "failed", "todo"], "The fix did not hold", "failed");
    case "held": return view(["done", "done", "done", "held"], "The fix held", "held");
    case "no_fix": return view(["done", "done", "none", "todo"], "No fix under way", "none");
    case "merged": return view(["done", "done", "none", "none"], "Merged into another", "none");
    case "fixed_by_agent": return view(["done", "done", "done", "held"], "Fixed by the agent", "held");
    case "fixed_by_person": return view(["done", "done", "done", "held"], "Fixed by on-call", "held");
    case "after_fix": return view(["done", "done", "done", "done"], "Cleared after a fix", "cleared");
    case "cleared": return view(["done", "done", "none", "done"], "Alert cleared", "cleared");
    default: return view(["done", "done", "todo", "todo"], unknown(p.stage), "none");
  }
}

function checking(left: number | null): string {
  if (left === null) return "Pull request to merge";
  if (left <= 0) return "Checking, overdue";
  return left < MINUTE ? "Checking, under a minute left" : `Checking, ${Math.ceil(left / MINUTE)} min left`;
}

// A stage a newer agent added: its own name, in words, and no colour.
const unknown = (stage: unknown): string => {
  const s = typeof stage === "string" ? stage.replace(/_/g, " ").trim() : "";
  return s ? s[0]!.toUpperCase() + s.slice(1) : "Unknown";
};
