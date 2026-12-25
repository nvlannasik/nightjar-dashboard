import { useEffect, useState, type ReactNode, type Ref } from "react";
import { Link } from "react-router";
import { openFinder } from "../app/finder";
import { cx } from "../lib/cx";
import { fmtElapsed } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Bird } from "./brand";
import { IconButton } from "./button";
import { Icon } from "./icon";
import { Links } from "./rows";

const SUFFIX = " · Nightjar";
type Crumbs = [string] | [{ label: string; to: string }, string];

/**
 * The top of a page: the document's title (the shell reads it aloud after a move), the phone's bar (the bird
 * on a first-level page, else the way back; the last crumb; the finder) and the head with the crumbs, how
 * old the data is, and the page's controls.
 */
export function PageHead({ crumbs, live, title, children }: { crumbs: Crumbs; live?: ReactNode; title?: string; children?: ReactNode }) {
  const parent = crumbs.length === 2 ? crumbs[0] : null;
  const last = crumbs[crumbs.length - 1] as string;
  const text = title ?? last;
  return (
    <>
      <title>{text.endsWith(SUFFIX) ? text : text + SUFFIX}</title>
      <div className="nj-bar nj-night">
        {parent
          ? <Link className="nj-iconbtn" to={parent.to} aria-label="Back"><Icon name="back" /></Link>
          : <span><Bird width={30} /></span>}
        <b>{last}</b>
        <IconButton icon="search" label="Find anything" onClick={openFinder} />
      </div>
      <div className="nj-pagehead nj-night">
        <nav className="nj-crumb" aria-label="Breadcrumb">
          {parent && <><Link to={parent.to}>{parent.label}</Link><i aria-hidden="true">/</i></>}
          <span aria-current="page">{last}</span>
        </nav>
        {live}
        {children}
      </div>
    </>
  );
}

/** How old what is on the page is. It ages by itself; only the change to "Could not refresh" is announced, once. */
export function Live({ at, failed, word = "Updated" }: { at: number; failed: boolean; word?: string }) {
  const now = useNow(1000);
  // The status element is there from the first render and gets its words after it: text that is present when
  // an element appears is not announced, text that arrives in it is.
  const [said, setSaid] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSaid(failed), 0);
    return () => clearTimeout(id);
  }, [failed]);
  // Nothing was ever read (TanStack's dataUpdatedAt is 0): there is no age to tell.
  if (!at) return null;
  const ms = now.getTime() - at;
  const age = fmtElapsed(ms);
  return (
    <>
      <span className="nj-live" data-state={failed ? "old" : undefined}>
        {failed ? `Could not refresh, this is from ${age} ago` : ms < 5000 ? `${word} just now` : `${word} ${age} ago`}
      </span>
      <span className="nj-sr" role="status">{said ? "Could not refresh" : ""}</span>
    </>
  );
}

export const Page = ({ busy, children }: { busy?: boolean; children: ReactNode }) => <div className="nj-page" aria-busy={busy || undefined}>{children}</div>;

/** A part of a page under its title (a heading, not a landmark: a page has many). With a note or a way on, they stand in its header. */
export function Section({ title, id, note, more, children }: { title: ReactNode; id?: string; note?: ReactNode; more?: ReactNode; children?: ReactNode }) {
  const heading = <h2>{title}</h2>;
  return (
    <section className="nj-sec" id={id}>
      {note || more ? <header>{heading}{note && <span className="nj-muted nj-small">{note}</span>}{more}</header> : heading}
      {children}
    </section>
  );
}

export const Columns = ({ children }: { children: ReactNode }) => <div className="nj-cols">{children}</div>;

const SIDE = { right: "nj-split", left: "nj-split nj-split--picks", preview: "nj-split nj-split--preview" } as const;
/** A page with a pane beside it: on the right, on the left (the days to pick from), or a preview of the chosen row. */
export const Split = ({ side, children }: { side: keyof typeof SIDE; children: ReactNode }) => <div className={SIDE[side]}>{children}</div>;

export const Aside = ({ label, children }: { label: string; children: ReactNode }) => <aside className="nj-aside" aria-label={label}>{children}</aside>;

/** The things to pick from, on the left of a `Split`. */
export const Picks = ({ label, children, ref }: { label: string; children: ReactNode; ref?: Ref<HTMLElement> }) => <nav ref={ref} className="nj-picks" aria-label={label}>{children}</nav>;

/**
 * One thing to pick (`name`: what a screen reader says when `sub` is only a part of it; `bad`: the sub is bad news and says it in red), a link
 * directly in `Picks` (the stylesheet lays its children out as a column, or a strip on the phone). The title is a name when `isName`.
 */
export const Pick = ({ to, title, sub, name, current, bad = false, isName = false }: { to: string; title: string; sub?: string; name?: string; current?: boolean; bad?: boolean; isName?: boolean }) => (
  <Link to={to} preventScrollReset className="nj-row nj-row--stacked" aria-label={name} aria-current={current ? "true" : undefined}>
    <span className="nj-strong" translate={isName ? "no" : undefined}>{title}</span>
    {sub && <span className={cx("nj-small", bad ? "nj-bad" : "nj-muted")}>{sub}</span>}
  </Link>
);

/** The parts of a page, each a link to its address (`id`) with how many it holds, where that is known. */
export const OnThisPage = ({ entries }: { entries: { id: string; title: string; count?: string }[] }) => (
  <nav className="nj-sec" aria-labelledby="on-this-page">
    <h2 id="on-this-page">On this page</h2>
    <Links items={entries.map((e) => ({ label: e.title, to: `#${e.id}`, note: e.count }))} />
  </nav>
);
