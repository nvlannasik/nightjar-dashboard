import type { ReactNode } from "react";
import { cx } from "../lib/cx";
import { Eye } from "./brand";
import { Icon } from "./icon";

type Kind = "needs" | "working" | "held" | "failed";

function Mark({ kind }: { kind: Kind }) {
  if (kind === "needs") return <Eye onBlock />;
  return <Icon name={kind === "working" ? "checking" : kind === "held" ? "fixed" : "failed"} turn={kind === "working"} />;
}

/**
 * The one block that asks for something, and what it turns into after the answer. `title` is the word that
 * opens it and says the state ("Needs your approval"), so the colour is never the only sign. A small block
 * has no mark and says its state to a screen reader only: it sits in a pane beside a list, with the state in its own words.
 */
export function Block({ kind, title, meta, what, why, actions, small = false }: {
  kind: Kind; title: string; meta?: ReactNode; what: ReactNode; why?: ReactNode; actions?: ReactNode; small?: boolean;
}) {
  return (
    <section className={cx("nj-block", `nj-block--${kind}`, small && "nj-block--small")}>
      {!small && <Mark kind={kind} />}
      <div className="nj-block__text">
        <p className={cx("nj-block__kind", small && "nj-sr")}>{title}{meta && <> <span>{meta}</span></>}</p>
        <p className="nj-block__what">{what}</p>
        {why && <p className="nj-block__why">{why}</p>}
      </div>
      {actions && <div className="nj-actions">{actions}</div>}
    </section>
  );
}
