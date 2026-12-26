import { Link } from "react-router";
import type { components } from "../../api/schema";
import { fmtInt } from "../../lib/format";
import { Icon } from "../../ui/icon";
import { Section } from "../../ui/page";
import { Lines } from "../../ui/rows";
import { State } from "../../ui/status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../../ui/table";
import { At } from "../../ui/time";
import { ratedConfidence } from "../../text/analysis";
import { whoText } from "../../ui/who";
import type { ProgressKind } from "../../lib/progress";
import { Folded } from "./Folded";
import { confirms, TIER_LIMIT } from "./keys";

/** A tier of this length is the newest rows, and may be only part of what there is. */
const newest = (n: number): string | undefined => (n >= TIER_LIMIT ? `the newest ${TIER_LIMIT}` : undefined);

type D = components["schemas"]["MemoryKeyDetail"];
type Fix = D["remediations"][number];
const incident = (id: number) => `/incidents/${id}`;

/** What a fix came to, in words: the check's verdict, or why there is none. A verdict or a status this page does not know is said as that. */
export function fixWords(r: Pick<Fix, "status" | "verdict">): [ProgressKind, string] {
  if (r.status === "failed") return ["failed", "Failed or cut off, see the incident"];
  if (r.status !== "succeeded") return ["none", "State not known to this page"];
  switch (r.verdict) {
    case "recovered": return ["held", "Held"];
    case "worse": return ["failed", "Made it worse"];
    case "unchanged": return ["none", "Did not hold"];
    case "inconclusive": return ["none", "No verdict"];
    case "pending": return ["working", "Not checked yet"];
    case null: return ["none", "No verdict"];
    default: return ["none", "Result not known to this page"];
  }
}

/** Where a row of this page leads: the incident it was found in. The whole row is the link. */
const Top = ({ id, children }: { id: number; children: React.ReactNode }) => <Link to={incident(id)} className="nj-line nj-line--top">{children}</Link>;

export function Confirmed({ rows, now }: { rows: D["learned"]; now: Date }) {
  return (
    <Section title="What a person confirmed" note={newest(rows.length)}>
      {rows.length === 0 ? <p className="nj-muted">Nobody has confirmed a cause for this alert.</p> : (
        <Lines>
          {rows.map((l, i) => (
            <Top key={`${l.incident_id}-${i}`} id={l.incident_id}>
              {confirms(l) ? <span className="nj-good nj-line__lead"><Icon name="fixed" /></span> : <span className="nj-muted nj-line__lead"><Icon name="account" /></span>}
              <span className="nj-line__grow">
                {l.confirmed_root_cause ? <span className="nj-strong nj-pre">{l.confirmed_root_cause}</span> : <span className="nj-muted">No cause was written</span>}
                <span className="nj-dim nj-line__sub">{[`Incident #${l.incident_id}`, l.action_taken, l.outcome ? `outcome: ${l.outcome}` : null, l.by ? `${confirms(l) ? "confirmed" : "recorded"} by ${whoText(l.by)}` : null].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="nj-muted nj-small"><At at={l.created_at} now={now} /></span>
            </Top>
          ))}
        </Lines>
      )}
    </Section>
  );
}

export function Tried({ rows, now }: { rows: D["remediations"]; now: Date }) {
  return (
    <Section title="What was tried" note={newest(rows.length)}>
      {rows.length === 0 ? <p className="nj-muted">Nothing was tried for this alert.</p> : (
        <Lines>
          {rows.map((r, i) => {
            const [kind, words] = fixWords(r);
            return (
              <Top key={`${r.incident_id}-${i}`} id={r.incident_id}>
                <span className="nj-line__grow nj-medium nj-pre">{r.summary}<span className="nj-muted nj-small nj-line__sub">Incident #{r.incident_id}</span></span>
                <State kind={kind}>{words}</State>
                <span className="nj-muted nj-small"><At at={r.created_at} now={now} /></span>
              </Top>
            );
          })}
        </Lines>
      )}
    </Section>
  );
}

export function Concluded({ rows, now }: { rows: D["rcas"]; now: Date }) {
  return (
    <Section title="What it concluded by itself" note={["hypotheses, not facts", newest(rows.length)].filter(Boolean).join(" · ")}>
      {rows.length === 0 ? <p className="nj-muted">No investigation of this alert is stored.</p> : (
        <Table label="What the agent concluded">
          <TableHeader><TableRow><TableHead>Incident</TableHead><TableHead>Root cause</TableHead><TableHead>Confidence</TableHead><TableHead num>When</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.incident_id}>
                <TableRowHead><Link className="nj-link" to={incident(r.incident_id)}>#{fmtInt(r.incident_id)}</Link></TableRowHead>
                <TableCell label="Root cause">{r.root_cause?.trim() ? <Folded text={r.root_cause} /> : <span className="nj-muted">none recorded</span>}</TableCell>
                <TableCell label="Confidence">{ratedConfidence(r.confidence) ?? <span className="nj-muted">not rated</span>}</TableCell>
                <TableCell label="When" num className="nj-nowrap"><At at={r.created_at} now={now} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}
