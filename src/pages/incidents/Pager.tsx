import { Link } from "react-router";
import { fmtInt } from "../../lib/format";
import { incidentsHref, PAGE_SIZE, pageWindow } from "./filters";
import type { Filters } from "./filters";

/**
 * Where you are in the range, and every way out of it. The count is shown whenever there are
 * rows; the controls only when there is somewhere to go. Next trusts `has_more` (the API's
 * over-fetch), not the count, which stops at its ceiling and cannot say how many pages remain.
 */
export function Pager({ f, rows, total, capped, hasMore, pending }: {
  /** The answer on screen is the previous request's: the count is withheld, the links follow the URL. */
  pending: boolean; f: Filters; rows: number; total: number; capped: boolean; hasMore: boolean;
}) {
  if (rows === 0) return null;
  const first = (f.page - 1) * PAGE_SIZE + 1;
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE), f.page);
  const to = (page: number) => incidentsHref({ ...f, page });
  // A step that leads nowhere keeps its slot, so the arrows a reader clicks repeatedly do not
  // slide sideways, but it stops being a control and is hidden from assistive tech.
  const step = (page: number, live: boolean, glyph: string, label: string, rel: string) => (
    <li>{live
      ? <Link className="step" to={to(page)} rel={rel} aria-label={label}>{glyph}</Link>
      : <span className="step off" aria-hidden="true">{glyph}</span>}</li>
  );
  return (
    <nav className="pager" aria-label="Pagination">
      <p className="pager-count">
        {pending ? `Loading page ${fmtInt(f.page)}…` : <>
          Showing <b>{fmtInt(first)}–{fmtInt(first + rows - 1)}</b> of <b>{fmtInt(total)}{capped ? "+" : ""}</b> incident{total === 1 ? "" : "s"}
        </>}
      </p>
      {(last > 1 || hasMore) && (
        <ul className="pages">
          {step(f.page - 1, f.page > 1, "←", "Previous page", "prev")}
          {pageWindow(f.page, last).map((n, i) => n === null
            ? <li key={`gap${i}`}><span className="gap" aria-hidden="true">…</span></li>
            : <li key={n}>{n === f.page
              ? <span className="cur" aria-current="page">{n}</span>
              : <Link to={to(n)} aria-label={`Page ${n}`}>{n}</Link>}</li>)}
          {step(f.page + 1, hasMore, "→", "Next page", "next")}
        </ul>
      )}
    </nav>
  );
}
