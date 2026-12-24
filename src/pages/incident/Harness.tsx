import type { UseQueryResult } from "@tanstack/react-query";
import type { components } from "../../api/schema";
import { fmtInt, fmtLatency } from "../../lib/format";
import { Section } from "../../ui/page";
import { Read } from "../../ui/read";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/table";

type E = components["schemas"]["HarnessEvent"];

/** start/end bracket a run and carry nothing a reader acts on. */
export const harnessEvents = (items: E[]): E[] => items.filter((e) => e.kind !== "start" && e.kind !== "end");

const Took = ({ ms }: { ms: number | null }) => (ms === null ? null : <> <span className="nj-muted">· {fmtLatency(ms)}</span></>);

function What({ e }: { e: E }) {
  if (e.kind === "tool") {
    return (
      <>
        <code translate="no">{e.name ?? ""}</code> <span className="nj-muted">{e.size === null ? "error" : `${fmtInt(e.size)} chars`}</span><Took ms={e.ms} />
        {e.first_line && <div className="nj-muted nj-small nj-first-line">{e.first_line.slice(0, 160)}</div>}
      </>
    );
  }
  if (e.kind === "llm") return <><code translate="no">{e.name ?? "llm"}</code><Took ms={e.ms} /></>;
  if (e.kind === "gate") {
    return <><code translate="no">{e.name ?? ""}</code> → <b>{e.outcome ?? ""}</b>{e.detail && <> <span className="nj-muted">{e.detail}</span></>}</>;
  }
  return e.name ? <span className="nj-muted">{e.name}</span> : null;
}

// The harness answers from its own endpoint (developer and up), so a failure stays in this section.
export function Harness({ query }: { query: UseQueryResult<{ items: E[] }> }) {
  return (
    <Section title="What the harness did" id="harness" note="from the investigation trace">
      <Read query={query} what="What the harness did" place="section">
        {(data) => (
          <Table label="What the harness did">
            <TableHeader><TableRow>{["Run", "Event", "What"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {harnessEvents(data.items).map((e) => (
                <TableRow key={e.id}>
                  <TableCell label="Run"><span className="nj-muted nj-run">{e.run}</span></TableCell>
                  <TableCell label="Event">{e.kind}</TableCell>
                  <TableCell label="What"><What e={e} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Read>
    </Section>
  );
}
