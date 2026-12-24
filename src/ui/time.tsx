import { fmtAgo, fmtDate, fmtWhen } from "../lib/format";

/** The relative reading as text, the exact instant as data (`datetime`) and one hover away. */
export function When({ at, now }: { at: string | null; now: Date }) {
  const d = at ? new Date(at) : null;
  if (!d || !Number.isFinite(d.getTime())) return <>—</>;
  return <time dateTime={d.toISOString()} title={fmtDate(at)}>{fmtAgo(at, now)}</time>;
}

/** The moment written out ("Today, 08:12") in the reader's zone, as `<time>` with the exact UTC stamp in its title. */
export function At({ at, now }: { at: string | null; now: Date }) {
  const d = at ? new Date(at) : null;
  if (!d || !Number.isFinite(d.getTime())) return <>—</>;
  return <time dateTime={d.toISOString()} title={fmtDate(at)}>{fmtWhen(at, now)}</time>;
}
