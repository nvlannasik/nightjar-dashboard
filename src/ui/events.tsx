import { Fragment, type ReactNode } from "react";
import { fmtDate } from "../lib/format";

/** What happened, in the order it happened. `at` is the instant (for `time`'s datetime), `time` what is printed. */
export function Events({ items }: {
  items: { at: string | null; time: string; day?: string | null; kind: "alert" | "agent" | "person" | "needs" | "held"; title: ReactNode; text?: ReactNode }[];
}) {
  return (
    <ol className="nj-events">
      {items.map((e, i) => (
        <Fragment key={i}>
          {e.day && <li className="nj-marker">{e.day}</li>}
          <li data-kind={e.kind}>
            <time dateTime={e.at ?? undefined} title={e.at ? fmtDate(e.at) : undefined}>{e.time}</time>
            <i aria-hidden="true" />
            <p><b>{e.title}</b>{e.text}</p>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

/** Why it happens: each step of a cause, with where it was read. */
export const Chain = ({ items }: { items: { title: ReactNode; note?: ReactNode; long?: boolean }[] }) => (
  <ol className="nj-chain">
    {items.map((c, i) => <li key={i} data-long={c.long || undefined}><b>{c.title}</b>{c.note && <small>{c.note}</small>}</li>)}
  </ol>
);
