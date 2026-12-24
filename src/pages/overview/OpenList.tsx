import { Link } from "react-router";
import { fmtDuration } from "../../lib/format";
import { useChanged } from "../../lib/useChanged";
import { count } from "../../lib/words";
import { Rows } from "../../ui/rows";
import { IncidentRow, lasted, type IncidentRowData as R } from "../IncidentRow";

export const OPEN_MAX = 5;

/** What is open besides the decision: those that wait first, then the API's order, five at most. */
export function OpenList({ rows, more, clusters, now }: { rows: R[]; more: number; clusters: boolean; now: Date }) {
  const shown = rows.slice(0, OPEN_MAX);
  const changed = useChanged(shown, "");
  const hidden = more + rows.length - shown.length;
  return (
    <>
      {shown.length > 0 && (
        <Rows>
          {shown.map((r) => <IncidentRow key={r.id} r={r} now={now} clusters={clusters} changed={changed.has(r.id)} end={fmtDuration(lasted(r, now))} />)}
        </Rows>
      )}
      {hidden > 0 && <p><Link className="nj-link" to="/incidents?resolved=false">{count(hidden)} more {hidden === 1 ? "is" : "are"} open</Link></p>}
    </>
  );
}
