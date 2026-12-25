import { Link } from "react-router";
import type { components } from "../../api/schema";
import { fmtInt } from "../../lib/format";
import { Section } from "../../ui/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../../ui/table";
import { modeWords, whenWords } from "./budget";

type Skill = components["schemas"]["SkillSummary"];

/** Where a playbook is read; the name is encoded, whatever it holds. */
export const skillPath = (name: string): string => `/context/${encodeURIComponent(name)}`;

/** When a playbook is carried, in one line: always, the words to choose between, or the pattern as written (all of it is on the playbook's page). */
export function LoadedFor({ s }: { s: Pick<Skill, "always" | "when"> }) {
  if (s.always) return <span className="nj-dim">always</span>;
  const mode = modeWords(s.when);
  if (mode) return <span className="nj-dim">{mode}</span>;
  const words = whenWords(s.when);
  return words !== null ? <span className="nj-dim nj-clip" translate="no">{words}</span> : <code className="nj-dim nj-clip" translate="no">{s.when}</code>;
}

export function Playbooks({ skills, max }: { skills: Skill[]; max: number }) {
  return (
    <Section title="Playbooks" note={`${fmtInt(skills.length)} ${skills.length === 1 ? "playbook" : "playbooks"}, ${fmtInt(max)} characters at most`}>
      {skills.length === 0 ? <p className="nj-muted">The agent has no playbook loaded.</p> : (
        <Table label="Playbooks" fixed widths={["24%", "34%", "28%", "14%"]}>
          <TableHeader><TableRow><TableHead>Playbook</TableHead><TableHead>What it adds</TableHead><TableHead>Loaded for</TableHead><TableHead num>Characters</TableHead></TableRow></TableHeader>
          <TableBody>
            {skills.map((s) => (
              <TableRow key={s.name}>
                <TableRowHead><Link className="nj-link" to={skillPath(s.name)} translate="no">{s.name}</Link></TableRowHead>
                <TableCell label="What it adds">{s.description}</TableCell>
                <TableCell label="Loaded for"><LoadedFor s={s} /></TableCell>
                <TableCell label="Characters" num>{fmtInt(s.chars)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}
