import { Fragment } from "react";
import { Link } from "react-router";
import type { components } from "../../api/schema";
import { fmtInt } from "../../lib/format";
import { outlineOf } from "../../text/markdown";
import { LinkButton } from "../../ui/button";
import { Section } from "../../ui/page";

type Core = components["schemas"]["CoreBudget"];

// shortcut: the slug counts every heading of the page, and `sections` holds only the `##` ones. A heading of another level with the same text
// before a `##` one would shift its address by one. The agent's rules do not do that, and Context.test.tsx pins it for the drawn prompt.
/** Each part of the rules with the address of its heading on the rules' page: the page's own slugger, so that a heading said twice has its second address. */
export const partLinks = (sections: string[]): { text: string; to: string }[] => {
  const ids = outlineOf(sections.map((s) => `## ${s}`).join("\n"));
  return sections.map((text, i) => ({ text, to: `/prompt#${ids[i]!.id}` }));
};

const count = (n: number, one: string, many: string): string => `${fmtInt(n)} ${n === 1 ? one : many}`;

export function Rules({ core }: { core: Core }) {
  const parts = partLinks(core.sections);
  return (
    <Section title="The rules">
      <div className="nj-line nj-panel">
        <span className="nj-line__grow">
          <span className="nj-strong">{count(core.lines, "line", "lines")}{parts.length > 0 && ` in ${count(parts.length, "part", "parts")}`}</span>
          {parts.length > 0 && (
            <span className="nj-dim">
              {parts.map((p, i) => <Fragment key={i}>{i > 0 && ", "}<Link className="nj-link" to={p.to}>{p.text}</Link></Fragment>)}
            </span>
          )}
          <span className="nj-muted nj-small">About {fmtInt(core.tokens)} tokens, sent with every request.</span>
        </span>
        <LinkButton to="/prompt">Read the rules</LinkButton>
      </div>
    </Section>
  );
}
