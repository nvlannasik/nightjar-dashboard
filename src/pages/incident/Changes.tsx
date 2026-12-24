import type { components } from "../../api/schema";
import { Panel } from "../../ui/blocks";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/old/table";
import { When } from "../../ui/time";
import { safeHref } from "../../lib/safeHref";

type C = components["schemas"]["Changes"];

const change = (c: C["changes"][number]) =>
  `${c.kind}${c.revision ? ` rev ${c.revision}` : ""}${(c.diff ?? []).map((d) => ` · ${d.field} ${d.from} → ${d.to}`).join("")}`;

// What changed in the namespace before the alert, collected before the investigation started. A
// source that could not be read is named, never silently dropped: unknown is not none.
export function Changes({ changes: ch, now }: { changes: C; now: Date }) {
  const none = ch.changes.length + ch.commits.length === 0;
  return (
    <Panel title="Recent changes" id="changes">
      {none ? <p className="sub">No changes found in the sources that were read.</p> : (
        <Table phone="stack">
          <TableHeader><TableRow>{["When", "What", "Change"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {ch.changes.map((c, i) => (
              <TableRow key={`c${i}`}>
                <TableCell label="When" className="when"><When at={c.at} now={now} /></TableCell>
                <TableCell label="What" className="mono" translate="no">{c.workload}</TableCell>
                <TableCell label="Change">{change(c)}</TableCell>
              </TableRow>
            ))}
            {ch.commits.map((c, i) => {
              const href = safeHref(c.url);
              return (
                <TableRow key={`k${i}`}>
                  <TableCell label="When" className="when"><When at={c.at} now={now} /></TableCell>
                  <TableCell label="What" className="mono" translate="no">
                    {href ? <a className="commit" href={href} rel="noreferrer noopener" target="_blank">{c.sha.slice(0, 7)}</a> : c.sha.slice(0, 7)}
                  </TableCell>
                  <TableCell label="Change">{c.message} — {c.author}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {ch.unread.length > 0 && <p className="sub">Not read: {ch.unread.join("; ")}</p>}
    </Panel>
  );
}
