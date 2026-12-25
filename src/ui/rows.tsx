import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "../lib/cx";
import { safeHref } from "../lib/safeHref";
import { Icon, type IconName } from "./icon";

/** A list of links, each a row from edge to edge. */
/** `ends`: the word at the end of each row stands in its own column at every width, and the text gives way to it. */
export const Rows = ({ children, ends = false }: { children: ReactNode; ends?: boolean }) => <ul className={cx("nj-rows", ends && "nj-rows--ends")}>{children}</ul>;

/**
 * `children` (the track, the state) stand between the text and `end`, which is the time. `changed` lights the row once.
 * `onPoint` is called when the pointer comes onto the row or the focus does, `onLeave` when it goes (a pane beside the list follows it).
 */
export function Row({ to, lead, title, sub, end, current, changed, keepScroll, onPoint, onLeave, children }: {
  to: string; keepScroll?: boolean; lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; current?: boolean; changed?: boolean; onPoint?: () => void; onLeave?: () => void; children?: ReactNode;
}) {
  return (
    <li>
      <Link to={to} preventScrollReset={keepScroll} className={cx("nj-row", changed && "nj-changed")} aria-current={current ? "true" : undefined} onMouseEnter={onPoint} onFocus={onPoint} onMouseLeave={onLeave} onBlur={onLeave}>
        {lead}
        <span className="nj-row__text">
          <span className="nj-row__title">{title}</span>
          {sub && <span className="nj-row__sub">{sub}</span>}
        </span>
        {children}
        {end && <span className="nj-row__time">{end}</span>}
      </Link>
    </li>
  );
}

export const Lines = ({ children }: { children: ReactNode }) => <div className="nj-lines">{children}</div>;

/** One small thing: a name with what it is, then a figure (`fill`, `w` px wide) and an end. A link when it has an address. */
export function Line({ to, title, sub, fill, w = 116, end }: { to?: string; title: ReactNode; sub?: ReactNode; fill?: ReactNode; w?: number; end?: ReactNode }) {
  const inner = (
    <>
      <span className={cx("nj-line__grow", !sub && "nj-medium")}>
        <span className={sub ? "nj-strong" : undefined}>{title}</span>
        {sub && <span className="nj-muted nj-small">{sub}</span>}
      </span>
      {fill && <span className="nj-line__fill" style={{ "--w": `${w}px` } as CSSProperties}>{fill}</span>}
      {/* with a figure the end is always there, so that the figures of every line start at the same place */}
      {(end || fill) && <span className="nj-line__end nj-muted nj-small nj-num">{end}</span>}
    </>
  );
  return to ? <Link to={to} className="nj-line">{inner}</Link> : <div className="nj-line">{inner}</div>;
}

/** Pairs of a name and a value. */
export const Kv = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="nj-kv">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
);

type Item = { label: string; to?: string; href?: string; onClick?: () => void; icon?: IconName; note?: ReactNode };

/** Ways on, each one control: an address in the app, one that leaves (new tab, http(s) only, else plain text), or an action. */
export function Links({ items }: { items: Item[] }) {
  return (
    <div className="nj-links">
      {items.map((it, i) => {
        const inner = <>{it.icon && <Icon name={it.icon} />}<span>{it.label}</span>{it.note && <small>{it.note}</small>}</>;
        if (it.to !== undefined) return <Link key={i} to={it.to}>{inner}</Link>;
        if (it.href !== undefined) {
          const safe = safeHref(it.href);
          return safe
            ? <a key={i} href={safe} target="_blank" rel="noreferrer noopener">{inner}<span className="nj-sr">(opens in a new tab)</span></a>
            : <span key={i}>{it.label}</span>;
        }
        return <button key={i} type="button" onClick={it.onClick}>{inner}</button>;
      })}
    </div>
  );
}
