import type { components } from "../api/schema";
import { fmtUsd } from "../lib/format";

/** A backend's cost, or why there is none: nothing reported is not the same as not priced. */
export function Cost({ line: l }: { line: components["schemas"]["TokenLine"] }) {
  if (l.input + l.output === 0) return <span className="nj-muted">not reported</span>;
  return l.cost_usd === null ? <span className="nj-muted">not priced</span> : <>{fmtUsd(l.cost_usd)}</>;
}
