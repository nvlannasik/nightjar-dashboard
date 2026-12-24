import type { ReactNode } from "react";

/** What happened, in the order it happened. `at` is the instant (for `time`'s datetime), `time` what is printed. */
export function Events({ items }: {
  items: { at: string | null; time: string; kind: "alert" | "agent" | "person" | "needs" | "held"; title: ReactNode; text?: ReactNode }[];
}) {
  return (
    <ol className="nj-events">
      {items.map((e, i) => (
        <li key={i} data-kind={e.kind}>
          <time dateTime={e.at ?? undefined}>{e.time}</time>
          <i aria-hidden="true" />
          <p><b>{e.title}</b>{e.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** Why it happens: each step of a cause, with where it was read. */
export const Chain = ({ items }: { items: { title: ReactNode; note?: ReactNode }[] }) => (
  <ol className="nj-chain">
    {items.map((c, i) => <li key={i}><b>{c.title}</b>{c.note && <small>{c.note}</small>}</li>)}
  </ol>
);
