import { Link } from "react-router";

/** Links that are the same page seen another way: the current one says so with aria-current, not by colour alone. */
export function Seg({ label, items }: { label: string; items: { label: string; to: string; current: boolean; count?: string }[] }) {
  return (
    <div className="nj-seg" role="group" aria-label={label}>
      {items.map((it) => (
        <Link key={it.to} to={it.to} preventScrollReset aria-current={it.current ? "true" : undefined}>
          {it.label}
          {it.count && <> <span className="nj-muted">{it.count}</span></>}
        </Link>
      ))}
    </div>
  );
}

/** A choice made on the page itself, with no address of its own: buttons, the chosen one aria-pressed. */
export function SegButtons<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="nj-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
