import type { UseQueryResult } from "@tanstack/react-query";
import type { components } from "../../api/schema";
import { fmtInt, fmtLatency } from "../../lib/format";
import { Panel } from "../../ui/blocks";
import { QueryView } from "../../ui/query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/old/table";

type E = components["schemas"]["HarnessEvent"];

/** start/end bracket a run and carry nothing a reader acts on. */
export const harnessEvents = (items: E[]): E[] => items.filter((e) => e.kind !== "start" && e.kind !== "end");

const Took = ({ ms }: { ms: number | null }) => (ms === null ? null : <> <span className="meta">· {fmtLatency(ms)}</span></>);

function What({ e }: { e: E }) {
  if (e.kind === "tool") {
    return (
      <>
        <code translate="no">{e.name ?? ""}</code> <span className="meta">{e.size === null ? "error" : `${fmtInt(e.size)} chars`}</span><Took ms={e.ms} />
        {e.first_line && <div className="meta first-line">{e.first_line.slice(0, 160)}</div>}
      </>
    );
  }
  if (e.kind === "llm") return <><code translate="no">{e.name ?? "llm"}</code><Took ms={e.ms} /></>;
  if (e.kind === "gate") {
    return <><code translate="no">{e.name ?? ""}</code> → <strong>{e.outcome ?? ""}</strong>{e.detail && <> <span className="meta">{e.detail}</span></>}</>;
  }
  return e.name ? <span className="meta">{e.name}</span> : null;
}

// The harness answers from its own endpoint (developer and up), so a failure stays in this panel.
export function Harness({ query }: { query: UseQueryResult<{ items: E[] }> }) {
  return (
    <Panel title="What the harness did" id="harness" trailing={<span className="meta">from the investigation trace</span>}>
      <QueryView query={query}>
        {(data) => (
          <Table phone="pairs">
            <TableHeader><TableRow>{["Run", "Event", "What"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {harnessEvents(data.items).map((e) => (
                <TableRow key={e.id}>
                  <TableCell label="Run"><span className="meta run">{e.run}</span></TableCell>
                  <TableCell label="Event">{e.kind}</TableCell>
                  <TableCell label="What"><What e={e} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </QueryView>
    </Panel>
  );
}
