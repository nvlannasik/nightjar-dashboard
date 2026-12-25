import { Fragment } from "react";

/** A trigger pattern as written, text only. It breaks after a `|` before it breaks inside a word, and past twelve lines it scrolls (the box can be focused and read by name). */
export const Pattern = ({ text }: { text: string }) => (
  <pre className="nj-pattern" translate="no" tabIndex={0} role="region" aria-label="The pattern">
    {text.split("|").map((part, i) => <Fragment key={i}>{i > 0 && <>|<wbr /></>}{part}</Fragment>)}
  </pre>
);
