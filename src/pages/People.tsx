import { usePeople } from "../api/queries";
import { fmtInt } from "../lib/format";
import { count } from "../lib/words";
import { useNow } from "../lib/useNow";
import { Icon } from "../ui/icon";
import { Live, Page, PageHead, Section } from "../ui/page";
import { Empty, Read } from "../ui/read";
import { Scene } from "../ui/scene";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../ui/table";
import { Members } from "./people/Members";
import { isDashboard, namesNote, policyRows, tidy, titleOf } from "./people/words";

const LEDE = "These lists live in the agent's settings and decide what it listens to in Slack. Accounts for this dashboard are under Users.";

/** Who may approve a fix, ask the agent and be paged, and everyone the agent knows with what they did in the last 30 days. */
export function People() {
  const q = usePeople();
  const now = useNow();
  return (
    <>
      <PageHead crumbs={["People"]} live={q.data && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what="The people">
        {(p) => {
          const open = p.policy.approve.open;
          const note = p.members.some((m) => m.listed && m.name === null && !isDashboard(m.id)) ? namesNote(p.names_error) : null;
          const todo = tidy(p);
          return (
            <>
              <Scene title={open ? <span className="nj-bad">{titleOf(p)}</span> : titleOf(p)} lede={LEDE} />
              <Page>
                <Section title="Who may do what">
                  <Table label="Who may do what" fixed widths={["38%", "34%", "28%"]}>
                    <TableHeader><TableRow><TableHead>Permission</TableHead><TableHead>Who</TableHead><TableHead>Set by</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {policyRows(p).map((r) => (
                        <TableRow key={r.what}>
                          <TableRowHead>{r.what}</TableRowHead>
                          <TableCell label="Who"><span className={r.open ? "nj-bad nj-medium" : undefined}>{r.who}</span></TableCell>
                          <TableCell label="Set by">
                            {r.setting === null ? "the role Admin" : <><span className="nj-mono" translate="no">{r.setting}</span>{r.open && <span className="nj-muted nj-small"> is empty</span>}{r.whileEmpty && <span className="nj-muted nj-small"> while <span className="nj-mono" translate="no">{r.whileEmpty}</span> is empty</span>}</>}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Section>
                <Section title="Everyone the agent knows" note={p.members.length > 0 ? `${fmtInt(p.members.length)} ${p.members.length === 1 ? "person" : "people"}` : undefined}>
                  {note && <p className="nj-stale">{note}</p>}
                  {p.members.length === 0
                    ? <Empty title="Nobody is on a list and nobody has decided a fix in the last 30 days">Set the lists in the agent's settings to say who may approve, ask and be paged.</Empty>
                    : <Members members={p.members} policy={p.policy} namesError={p.names_error} now={now} />}
                </Section>
                {todo.length > 0 && (
                  <div className="nj-panel">
                    <h2 className="nj-actions nj-strong"><Icon name="failed" />{todo.length > 10 ? todo.length : count(todo.length)} {todo.length === 1 ? "thing" : "things"} to tidy</h2>
                    {todo.map((t) => <p className="nj-dim" key={t}>{t}</p>)}
                  </div>
                )}
              </Page>
            </>
          );
        }}
      </Read>
    </>
  );
}
