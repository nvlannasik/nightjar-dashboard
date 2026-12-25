import type { components } from "../../api/schema";
import { Icon } from "../../ui/icon";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../../ui/table";
import { When } from "../../ui/time";
import { initials } from "./initials";
import { called, inSlack, isDashboard, unknownToSlack } from "./words";

type M = components["schemas"]["Member"];
type Policy = components["schemas"]["PeoplePolicy"];

/** A mark and its word, for yes; the word alone, quiet, for no. */
const Yes = ({ yes }: { yes: boolean }) =>
  yes ? <span className="nj-good"><Icon name="cleared" /><span className="nj-sr">yes</span></span> : <span className="nj-muted">no</span>;

const decisions = (m: M): string => [m.approved > 0 && `${m.approved} approved`, m.rejected > 0 && `${m.rejected} rejected`].filter(Boolean).join(", ");

function Last({ m, now }: { m: M; now: Date }) {
  if (m.approved === 0) return <span className="nj-muted">none</span>;
  // The time is the fix's executed_at, set when the fix is claimed: an approval whose fix was never claimed has none, so the count is true and the time is not known.
  return m.last_approval ? <When at={m.last_approval} now={now} /> : <span className="nj-muted">time not recorded</span>;
}

/** What stands under the name: the handle and the title as Slack gave them, then what the lists say of the person. */
const under = (m: M, namesError: string | null): string =>
  [m.handle && `@${m.handle}`, m.title, m.deactivated && "left Slack", unknownToSlack(m, namesError) && "No Slack profile", !m.listed && !isDashboard(m.id) && "on no list"].filter(Boolean).join(", ");

function Person({ m, namesError }: { m: M; namesError: string | null }) {
  const sub = under(m, namesError);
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

/** Whether this person may do it, from what the agent says of the rule: an open rule is open to everyone in Slack, a dashboard account is no Slack user, and somebody who left or is unknown to Slack can do neither. */
const mayAsk = (m: M, p: Policy, e: string | null): boolean => !isDashboard(m.id) && inSlack(m, e) && (p.mention.open || m.allowed || m.on_call || m.approver);
const mayApprove = (m: M, p: Policy, e: string | null): boolean => (isDashboard(m.id) ? m.approver : inSlack(m, e) && (m.approver || p.approve.open));

export function Members({ members, policy, namesError, now }: { members: M[]; policy: Policy; namesError: string | null; now: Date }) {
  return (
    <Table label="Everyone the agent knows">
      <TableHeader>
        <TableRow>
          <TableHead>Person</TableHead><TableHead>On call</TableHead><TableHead>Approves</TableHead><TableHead>Asks</TableHead><TableHead>Decisions, 30 days</TableHead><TableHead>Last approval, 30 days</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((m) => (
          <TableRow key={m.id}>
            <TableRowHead><Person m={m} namesError={namesError} /></TableRowHead>
            <TableCell label="On call"><Yes yes={m.on_call} /></TableCell>
            <TableCell label="Approves"><Yes yes={mayApprove(m, policy, namesError)} /></TableCell>
            <TableCell label="Asks"><Yes yes={mayAsk(m, policy, namesError)} /></TableCell>
            <TableCell label="Decisions, 30 days">{decisions(m) || <span className="nj-muted">none</span>}</TableCell>
            <TableCell label="Last approval, 30 days"><Last m={m} now={now} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
