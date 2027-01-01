import type { ReactNode } from "react";
import { inlineMrkdwn } from "../../text/mrkdwn";
import { Bird } from "../../ui/brand";
import { Icon } from "../../ui/icon";
import { Long } from "./Long";

// A ``` fence is verbatim: an asterisk in a kubectl line is part of the command. An unclosed fence stays text.
const FENCE = /(```[^\n`]*\n[\s\S]*?```)/;
const FENCED = /^```[^\n`]*\n([\s\S]*?)\n?```$/;

/** `<@U0EXAMPLE1>` is how Slack stores a mention; the person wrote "@" and a name, and the record carries only the id (or a label after a bar). */
export const mentions = (text: string): string => text.replace(/<@([A-Z0-9]+)(?:\|([^<>]*))?>/g, (_m, id: string, label?: string) => `@${label || id}`);

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">" };
/** What a person or an alert wrote, as Slack delivered it: mentions named, and the three entities Slack escapes turned back, in one pass (`&amp;lt;` is `&lt;`). Mentions first: `&lt;@U1&gt;` is text, not a mention. */
export const spoken = (text: string): string => mentions(text).replace(/&(amp|lt|gt);/g, (_m, e: string) => ENTITY[e]!);

/** Line breaks off both ends, in one pass: a pattern for a run at the end is quadratic on a long run of them in the middle. */
function stripNewlines(s: string): string {
  let a = 0, b = s.length;
  while (a < b && s[a] === "\n") a++;
  while (b > a && s[b - 1] === "\n") b--;
  return s.slice(a, b);
}

/** What was written, as Slack shows it (bold, italics, code), line breaks kept, and nothing that is not text. */
export function Written({ text }: { text: string }): ReactNode {
  return text.split(FENCE).map((part, i) => {
    const fence = FENCED.exec(part);
    if (fence) return <pre key={i} translate="no" className="nj-said__code">{fence[1]}</pre>;
    const body = stripNewlines(part);
    return body ? <p key={i} className="nj-pre">{inlineMrkdwn(body)}</p> : null;
  });
}

/** What the harness put in front of a turn's text, closed: the time context, its markers, the data it gathered. Shown whole when opened. */
export const Before = ({ text }: { text: string }) =>
  text.trim() === "" ? null : <details className="nj-fold"><summary>What the harness put before it</summary><span className="nj-pre">{text}</span></details>;

/** One speaker and what they said: each text its own block, folded when it is long. `before`: what the harness put in front of it. `posted`: the text is Slack mrkdwn as posted, its entities turned back once. */
export function Said({ who, face, texts, before = "", posted = false }: { who: string; face: "person" | "agent" | "other"; texts: string[]; before?: string; posted?: boolean }) {
  return (
    <div className="nj-said">
      <span className="nj-face" aria-hidden="true" data-plain={face === "agent" ? "" : undefined}>
        {face === "agent" ? <Bird width={20} /> : <Icon name="account" />}
      </span>
      <div>
        <p className="nj-said__who">{who}</p>
        {texts.map((t, i) => <Long key={i} text={face === "person" || posted ? spoken(t) : mentions(t)}>{(shown) => <div className="nj-said__text"><Written text={shown} /></div>}</Long>)}
        <Before text={before} />
      </div>
    </div>
  );
}

/** What the code around the model wrote, in its own words, as a line between the speakers. */
export const Harness = ({ text, before = "" }: { text: string; before?: string }) => (
  <>
    <Long text={mentions(text)}>{(shown) => <p className="nj-marker"><span className="nj-pre">The harness wrote: {inlineMrkdwn(shown)}</span></p>}</Long>
    <Before text={before} />
  </>
);

/** The agent's own question about an alert merged into the incident: its words, under a mark that says whose they are. */
export const Related = ({ text, before }: { text: string; before: string }) => (
  <>
    <p className="nj-marker">The agent asked itself about a related alert</p>
    <Long text={spoken(text)}>{(shown) => <div className="nj-said__text"><Written text={shown} /></div>}</Long>
    <Before text={before} />
  </>
);

/** The text the agent wrote from the alert and gave the model first: not a person's, so it carries the harness' mark. */
export const Alert = ({ text, before }: { text: string; before: string }) => (
  <>
    <p className="nj-marker">The alert, as the agent gave it to the model</p>
    <Long text={spoken(text)}>{(shown) => <div className="nj-said__text"><Written text={shown} /></div>}</Long>
    <Before text={before} />
  </>
);
