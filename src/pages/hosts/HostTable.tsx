import { Link } from "react-router";
import { cx } from "../../lib/cx";
import { fmtElapsed } from "../../lib/format";
import { cap } from "../../lib/words";
import { Spark } from "../../ui/figures";
import { Meter } from "../../ui/meter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../../ui/table";
import { flagWords, fmtMi, hostTo, memoryHot, missing, whereOf, type Card } from "./facts";

const NO_REPORT = <span className="nj-muted">no report</span>;

/** The host, and where it is: a link to its page. */
export const HostName = ({ c }: { c: Card }) => (
  <Link to={hostTo(c)} className="nj-name"><span translate="no">{c.name}</span><small>{whereOf(c)}</small></Link>
);

/** What is left of memory: the figure, and the lowest of each six hours of the week beside it (a gap is a gap). */
function Memory({ c }: { c: Card }) {
  const h = c.host;
  if (!h) return NO_REPORT;
  const seen = c.lowest_7d.filter((v): v is number => v !== null);
  const hot = memoryHot(c);
  return (
    <span className="nj-figure">
      <span className={cx("nj-medium", h.stale ? "nj-muted" : hot && "nj-bad")}>{fmtMi(h.available_mi)}</span>
      <Spark line={h.stale ? [] : c.lowest_7d} />
      {seen.length > 0 && <span className="nj-sr">, the lowest of the last seven days was {fmtMi(Math.min(...seen))}</span>}
      {h.stale && <small className="nj-muted">as it was {fmtElapsed(h.age_seconds * 1000)} ago</small>}
    </span>
  );
}

function Disk({ c }: { c: Card }) {
  const h = c.host;
  if (!h) return NO_REPORT;
  const d = h.disk;
  if (!d) return <span className="nj-muted">no figure</span>;
  const alarm = d.tone === "critical" ? "nj-bad nj-medium" : undefined;
  return (
    <div className="nj-cellmeter" data-off={h.stale ? "" : undefined}>
      <Meter parts={[{ fill: d.tone === "critical" ? "hot" : d.tone === "warning" ? "warm" : "calm", pct: d.used_pct }]} />
      <span className={cx("nj-small", alarm)}>{d.used_pct}% used</span>
    </div>
  );
}

/** The flags in words, worst first; a host with none says what it has room for. */
function Know({ c }: { c: Card }) {
  // A flag already says why there is no report; what else was not read is said after the flags.
  const gaps = missing(c).filter((g) => c.flags.length === 0 || g !== "no report");
  if (c.flags.length + gaps.length > 0) return <ul className="nj-flags">{[...c.flags.map((f) => flagWords(f.text)), ...gaps.map((g) => `${cap(g)}.`)].map((t, i) => <li key={i}>{t}</li>)}</ul>;
  if (c.pods) return <span className="nj-muted">{c.pods.count} {c.pods.count === 1 ? "pod" : "pods"}, room for {fmtMi(c.pods.headroom_mi)} more</span>;
  if (c.agent && c.agent.units.length > 0) return <span className="nj-muted">may restart <span translate="no">{c.agent.units.join(", ")}</span></span>;
  return <span className="nj-muted">nothing flagged</span>;
}

const COLUMNS = ["Host", "Memory left, 7 days", "Disk", "What to know"];
const WIDTHS = ["19%", "27%", "14%", "40%"];

export function HostTable({ label, cards }: { label: string; cards: Card[] }) {
  return (
    <Table label={label} fixed widths={WIDTHS}>
      <TableHeader><TableRow>{COLUMNS.map((n) => <TableHead key={n}>{n}</TableHead>)}</TableRow></TableHeader>
      <TableBody>
        {cards.map((c) => (
          <TableRow key={`${c.cluster}/${c.id}`}>
            <TableRowHead><HostName c={c} /></TableRowHead>
            <TableCell label={COLUMNS[1]!}><Memory c={c} /></TableCell>
            <TableCell label={COLUMNS[2]!}><Disk c={c} /></TableCell>
            <TableCell label={COLUMNS[3]!}><Know c={c} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
