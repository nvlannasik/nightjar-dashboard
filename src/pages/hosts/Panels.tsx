import type { ReactNode } from "react";
import { Button } from "../../ui/button";
import { Icon } from "../../ui/icon";
import { Section } from "../../ui/page";
import { notAsked, reasonWords, type Group } from "./facts";

/** One cluster that did not answer: why, what is known without it, and a way to ask again. Never shown as healthy or as gone. */
export function NotRead({ g, busy, onRetry }: { g: Group; busy: boolean; onRetry: () => void }) {
  return (
    <div className="nj-panel nj-panel--row">
      <span className="nj-bad"><Icon name="failed" /></span>
      <p>
        <b className="nj-strong"><span translate="no">{g.name}</span> was not read.</b>{" "}
        <span className="nj-dim">{notAsked(g) ? `The agent has no connection to ${g.name}. ` : ""}{reasonWords(g)} {g.cards.length === 0 ? "Its hosts are neither shown as healthy nor as gone." : "Only what its host agents report is shown."}</span>
      </p>
      {!notAsked(g) && <Button busy={busy} onClick={onRetry}>Try now</Button>}
    </div>
  );
}

/** What the API could not read that no panel above says. Text as it came. */
export function UnreadLines({ lines }: { lines: string[] }): ReactNode {
  if (lines.length === 0) return null;
  return (
    <Section title="Not everything could be read">
      <ul className="nj-notes">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </Section>
  );
}
