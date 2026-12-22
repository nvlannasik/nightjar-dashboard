import { fmtAgo, fmtDate } from "../lib/format";

/** The relative reading as text, the exact instant as data (`datetime`) and one hover away. */
export function When({ at, now }: { at: string | null; now: Date }) {
  const d = at ? new Date(at) : null;
  if (!d || !Number.isFinite(d.getTime())) return <>—</>;
  return <time dateTime={d.toISOString()} title={fmtDate(at)}>{fmtAgo(at, now)}</time>;
}
