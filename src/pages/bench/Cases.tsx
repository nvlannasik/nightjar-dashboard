import { fmtDate, fmtDayShort } from "../../lib/format";
import { Section } from "../../ui/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../../ui/table";
import { named, shortBackends, table, triesOf, triesWords, type Kind, type Run } from "./runs";
import type { components } from "../../api/schema";

/** One try for each dot: a filled one passed, an open one did not; the words are for a screen reader. */
export const Dots = ({ kinds, words }: { kinds: Kind[]; words: string }) => (
  <span className="nj-dots" role="img" aria-label={words}>{kinds.map((k, i) => <i key={i} data-failed={k === "fail" ? "" : undefined} data-thrown={k === "thrown" ? "" : undefined} />)}</span>
);

const day = (r: Run): string => (Number.isFinite(Date.parse(r.at)) ? fmtDayShort(new Date(r.at).toISOString().slice(0, 10)) : r.at);
const config = (r: Run): string => (r.backends ? shortBackends(r.backends) : "configuration not recorded");

/** The name of a case in words, with its id under it; an id the page has no words for is the id alone. */
export function CaseName({ id }: { id: string }) {
  const c = named(id);
  return c.words === null ? <span className="nj-mono" translate="no">{id}</span> : <>{c.words}<small className="nj-mono nj-muted" translate="no">{id}</small></>;
}

/** The cases of the last whole runs, a row for each and a run in each column, the cases that ever failed first. */
export function Cases({ history }: { history: components["schemas"]["BenchHistory"] }) {
  const { columns, rows } = table(history);
  if (columns.length === 0) return null;
  return (
    <Section title="Cases" note="the last whole runs, the oldest first" more={
      <ul className="nj-legend"><li><span className="nj-dots" aria-hidden="true"><i /></span>passed</li><li><span className="nj-dots" aria-hidden="true"><i data-failed="" /></span>failed</li><li><span className="nj-dots" aria-hidden="true"><i data-thrown="" /></span>did not run</li></ul>}>
      <Table label="Cases" fixed widths={["34%", ...columns.map(() => `${66 / columns.length}%`)]}>
        <TableHeader><TableRow>
          <TableHead>Case</TableHead>
          {columns.map((r) => <TableHead key={r.at}><time dateTime={r.at} title={Number.isFinite(Date.parse(r.at)) ? fmtDate(r.at) : undefined}>{day(r)}</time><small className="nj-muted nj-mono" translate="no">{config(r)}</small></TableHead>)}
        </TableRow></TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableRowHead><CaseName id={row.id} /></TableRowHead>
              {row.marks.map((m, i) => (
                <TableCell key={columns[i]!.at} label={`${day(columns[i]!)}, ${config(columns[i]!)}`}>
                  {m === null ? <span className="nj-muted">not in this run</span> : m === "" ? <span className="nj-muted">did not run</span>
                    
                    : (() => { const k = triesOf(columns[i]!, row.id, m); return <Dots kinds={k} words={triesWords(k)} />; })()}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}
