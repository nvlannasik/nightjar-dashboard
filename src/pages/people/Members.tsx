import type { components } from "../../api/schema";
import { Icon } from "../../ui/icon";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../../ui/table";
import { When } from "../../ui/time";
import { initials } from "./initials";
import { called, isDashboard } from "./words";

type M = components["schemas"]["Member"];
type Policy = components["schemas"]["PeoplePolicy"];

/** A mark and its word, for yes; the word alone, quiet, for no. */
const Yes = ({ yes }: { yes: boolean }) =>
  yes ? <span className="nj-good"><Icon name="cleared" /><span className="nj-sr">yes</span></span> : <span className="nj-muted">no</span>;

const decisions = (m: M): string => [m.approved > 0 && `${m.approved} approved`, m.rejected > 0 && `${m.rejected} rejected`].filter(Boolean).join(", ");

function Last({ m, now }: { m: M; now: Date }) {
  if (m.approved === 0) return <span className="nj-muted">none</span>;
  // An approval that has not run has no time: the count is true and the time is not known.
  return m.last_approval ? <When at={m.last_approval} now={now} /> : <span className="nj-muted">time not recorded</span>;
}

/** What stands under the name: the handle and the title as Slack gave them, then what the lists say of the person. */
const under = (m: M): string =>
  [m.handle && `@${m.handle}`, m.title, m.deactivated && "left Slack", !m.listed && !isDashboard(m.id) && "on no list"].filter(Boolean).join(", ");

function Person({ m }: { m: M }) {
  const sub = under(m);
  return (
    <span className="nj-person">
      <span className="nj-face" aria-hidden="true">{initials(m.name ?? m.id)}</span>
      <span>
        {m.name === null ? <span className="nj-mono" translate="no">{m.id}</span> : <span translate={isDashboard(m.id) ? "no" : undefined}>{called(m)}</span>}
        {sub && <small>{sub}</small>}
      </span>
    </span>
  );
}

/** Whether this person may do it, from what the agent says of the rule: an open rule is open to everyone in Slack, and a dashboard account is no Slack user. */
const mayAsk = (m: M, p: Policy): boolean => !isDashboard(m.id) && (p.mention.open || m.allowed || m.on_call || m.approver);
const mayApprove = (m: M, p: Policy): boolean => m.approver || (!isDashboard(m.id) && p.approve.open);

export function Members({ members, policy, now }: { members: M[]; policy: Policy; now: Date }) {
  return (
    <Table label="Everyone the agent knows">
      <TableHeader>
        <TableRow>
          <TableHead>Person</TableHead><TableHead>On call</TableHead><TableHead>Approves</TableHead><TableHead>Asks</TableHead><TableHead>Decisions, 30 days</TableHead><TableHead>Last approval</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((m) => (
          <TableRow key={m.id}>
            <TableRowHead><Person m={m} /></TableRowHead>
            <TableCell label="On call"><Yes yes={m.on_call} /></TableCell>
            <TableCell label="Approves"><Yes yes={mayApprove(m, policy)} /></TableCell>
            <TableCell label="Asks"><Yes yes={mayAsk(m, policy)} /></TableCell>
            <TableCell label="Decisions, 30 days">{decisions(m) || <span className="nj-muted">none</span>}</TableCell>
            <TableCell label="Last approval"><Last m={m} now={now} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
