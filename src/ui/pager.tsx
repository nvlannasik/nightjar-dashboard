import { Link } from "react-router";
import { fmtInt } from "../lib/format";
import { PAGE_SIZE, pageWindow } from "../lib/pages";
import { Icon } from "./icon";

/**
 * Where you are in the range, and every way out of it. The count is shown whenever there are
 * rows; the controls only when there is somewhere to go. Next trusts `has_more` (the API's
 * over-fetch), not the count, which stops at its ceiling and cannot say how many pages remain.
 */
export function Pager({ page, to, noun, rows, total, capped, hasMore, pending }: {
  /** The answer on screen is the previous request's: the count is withheld, the links follow the URL. */
  pending: boolean; page: number; to: (page: number) => string;
  /** What is counted, in the singular: "incident", "alert". */
  noun: string; rows: number; total: number; capped: boolean; hasMore: boolean;
}) {
  if (rows === 0) return null;
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE), page);
  // A step that leads nowhere keeps its slot, so the arrows a reader clicks repeatedly do not
  // slide sideways, but it stops being a control and is hidden from assistive tech.
  const step = (page: number, live: boolean, icon: "back" | "next", label: string, rel: string) => (
    live
      ? <li><Link to={to(page)} rel={rel} aria-label={label}><Icon name={icon} /></Link></li>
      : <li aria-hidden="true"><span data-off="" /></li>
  );
  return (
    <div className="nj-foot">
      <p>
        {pending ? `Loading page ${fmtInt(page)}` : `Showing ${fmtInt(first)} to ${fmtInt(first + rows - 1)} of ${fmtInt(total)}${capped ? "+" : ""} ${noun}${total === 1 ? "" : "s"}`}
      </p>
      {(last > 1 || hasMore) && (
        <nav aria-label="Pages">
          <ul className="nj-pages">
            {step(page - 1, page > 1, "back", "Previous page", "prev")}
            {pageWindow(page, last).map((n, i) => n === null
              ? <li key={`gap${i}`} aria-hidden="true"><span>…</span></li>
              : <li key={n}>{n === page
                ? <span aria-current="page">{n}</span>
                : <Link to={to(n)} aria-label={`Page ${n}`}>{n}</Link>}</li>)}
            {step(page + 1, hasMore, "next", "Next page", "next")}
          </ul>
        </nav>
      )}
    </div>
  );
}
