import type { components } from "../../api/schema";
import { IconSpeech } from "../../app/icons";
import { Empty, Panel } from "../../ui/blocks";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/old/table";
import { When } from "../../ui/time";
import { Dash, ToneBadge, tone } from "../../ui/tone";
import { Who } from "../../ui/who";

export function Feedback({ rows, now }: { rows: components["schemas"]["FeedbackEntry"][]; now: Date }) {
  return (
    <Panel title="On-call feedback" id="feedback">
      {rows.length === 0 ? (
        <Empty headline="No on-call feedback yet." next="Reply in the Slack thread to record what actually fixed it." icon={<IconSpeech />} />
      ) : (
        <Table phone="stack">
          <TableHeader><TableRow>{["From", "Confirmed root cause", "Action taken", "Outcome", "When"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={i} data-tone={tone(r.outcome) || undefined}>
                <TableCell label="From"><Who p={r.from} /></TableCell>
                <TableCell label="Confirmed root cause">{r.confirmed_root_cause ?? "—"}</TableCell>
                <TableCell label="Action taken">{r.action_taken ?? "—"}</TableCell>
                <TableCell label="Outcome">{r.outcome ? <ToneBadge label={r.outcome} /> : <Dash />}</TableCell>
                <TableCell label="When" className="when"><When at={r.created_at} now={now} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}
