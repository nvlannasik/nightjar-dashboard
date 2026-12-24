import { severityClass } from "../lib/severity";
import type { ProgressKind, Step } from "../lib/progress";
import { Eye } from "./brand";
import { Icon, type IconName } from "./icon";

export type { Step };

const BARS = { critical: 3, warning: 2, lower: 1 } as const;

/** Three bars, as many as the severity's class lights; its name is the severity as it came ("High"), "Unrated" for none. */
export function Sev({ severity }: { severity: string | null }) {
  const name = severity?.trim();
  const level = name ? BARS[severityClass(name)] : 0;
  return (
    <svg className="nj-sev" data-level={level} viewBox="0 0 14 14" role="img" aria-label={name ? name[0]!.toUpperCase() + name.slice(1) : "Unrated"}>
      <rect x="1" y="8" width="3" height="5" rx="1" />
      <rect x="5.5" y="5" width="3" height="8" rx="1" />
      <rect x="10" y="2" width="3" height="11" rx="1" />
    </svg>
  );
}

/** How far an incident is, in four places: fired, cause, fix, checked. The picture has one name; the steps are for the eye. */
export function Track({ steps, label }: { steps: [Step, Step, Step, Step]; label: string }) {
  return (
    <span className="nj-track" role="img" aria-label={label}>
      {steps.map((s, i) => (
        <i key={i} data-step={s}>
          {s === "needs" && <Eye size={16} />}
          {s === "working" && <Icon name="checking" turn />}
        </i>
      ))}
    </span>
  );
}

const MARK: Record<Exclude<ProgressKind, "needs">, IconName> = { working: "checking", held: "fixed", cleared: "cleared", none: "no-fix", failed: "failed" };

/** The words of a state with the mark of its kind; `bare` has none, for a row whose `Track` already shows it. */
export function State({ kind, bare = false, children }: { kind: ProgressKind; bare?: boolean; children: React.ReactNode }) {
  return (
    <span className="nj-state" data-state={kind}>
      {!bare && (kind === "needs" ? <Eye size={17} /> : <Icon name={MARK[kind]} turn={kind === "working"} />)}
      {children}
    </span>
  );
}
