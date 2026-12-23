import { Fragment } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router";

// Ported from the TS dashboard's parts.ts. Text is React's: nothing here takes markup as a string.

// A page's heading as one row: where it is, what it is and a line about it on the left, and on
// the right the controls that govern the WHOLE page. `code`: the title is an identifier.
export function PageHead({ eyebrow, title, lede, tools, code }: {
  eyebrow: string; title: string; lede?: ReactNode; tools?: ReactNode; code?: boolean;
}) {
  return (
    <header className="page-head">
      <div className="page-title">
        <p className="eyebrow">{eyebrow}</p>
        <h1 translate={code ? "no" : undefined}>{code ? <Breakable name={title} /> : title}</h1>
        {lede && <p className="meta">{lede}</p>}
      </div>
      {tools && <div className="page-tools">{tools}</div>}
    </header>
  );
}

/** The title of ONE card, with an optional way onward at the far end. */
export const CardHead = ({ title, trailing }: { title: string; trailing?: ReactNode }) => (
  <header className="card-head"><h2 className="card-title">{title}</h2>{trailing}</header>
);

/** A titled card around a table (or the empty state standing in for one). `id` is an in-page link target. */
export const Panel = ({ title, id, trailing, children }: {
  title: string; id?: string; trailing?: ReactNode; children?: ReactNode;
}) => (
  <section className="card flush" id={id}>
    <CardHead title={title} trailing={trailing} />
    {children}
  </section>
);

// Every empty state names the fact and then the next move: a screen that only says "no data"
// leaves the reader unsure whether the system is broken or quiet. `icon` is the SECTION's own
// glyph, so an empty Remediation panel still wears the wrench.
export const Empty = ({ headline, next, icon }: { headline: string; next: ReactNode; icon?: ReactNode }) => (
  <div className="empty">
    {icon && <span className="kpi-icon" aria-hidden="true">{icon}</span>}
    <strong>{headline}</strong>
    <span>{next}</span>
  </div>
);

// An alert name is one long CamelCase token, so in a narrow column the browser breaks it
// anywhere (PersistentVolumeFillin/gUp). <wbr> offers the humps first, and a browser takes an
// offered break before it invents one.
export const Breakable = ({ name }: { name: string }) => (
  <span translate="no">
    {name.split(/(?<=[a-z0-9])(?=[A-Z])/).map((part, i) => (
      <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>
    ))}
  </span>
);

export type SegItem = { label: string; to: string; current: boolean; count?: number | string };

// A few views of one page, one of them current. LINKS, not a form: each is a URL, so it is
// bookmarkable and survives the back button. aria-current says which.
export const Seg = ({ label, items }: { label: string; items: SegItem[] }) => (
  <nav className="seg" aria-label={label}>
    {items.map((it) => (
      <Link key={it.label} to={it.to} aria-current={it.current ? "true" : undefined}>
        {it.label}
        {it.count ? <span className="seg-count">{it.count}</span> : null}
      </Link>
    ))}
  </nav>
);
