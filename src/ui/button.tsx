import type { ComponentProps, ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "../lib/cx";
import { safeHref } from "../lib/safeHref";
import { Icon, type IconName } from "./icon";

type Kind = "primary" | "secondary" | "quiet";
const nj = (kind: Kind) => `nj-btn nj-btn--${kind}`;

/**
 * Busy is not disabled: the name stays, the focus is not lost, and a second press is swallowed here
 * (preventDefault also stops a submit button from submitting twice).
 */
export function Button({ kind = "secondary", icon, busy = false, type = "button", className, onClick, children, ...rest }: ComponentProps<"button"> & {
  kind?: Kind; icon?: IconName; busy?: boolean;
}) {
  return (
    <button
      {...rest}
      type={type}
      className={cx(nj(kind), className)}
      aria-busy={busy || undefined}
      onClick={(e) => (busy ? e.preventDefault() : onClick?.(e))}
    >
      {busy ? <Icon name="checking" turn /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/** `to` stays in the app; `href` leaves it, in a new tab, and only for http(s): anything else is text. */
export function LinkButton({ to, href, kind = "secondary", icon, children }: {
  to?: string; href?: string; kind?: Kind; icon?: IconName; children: ReactNode;
}) {
  const inner = <>{icon && <Icon name={icon} />}{children}</>;
  if (to !== undefined) return <Link to={to} className={nj(kind)}>{inner}</Link>;
  const safe = safeHref(href);
  if (!safe) return <span>{children}</span>;
  return (
    <a href={safe} target="_blank" rel="noreferrer noopener" className={nj(kind)}>
      {inner} <span className="nj-sr">(opens in a new tab)</span>
    </a>
  );
}

export function IconButton({ icon, label, framed = false, type = "button", className, ...rest }: ComponentProps<"button"> & {
  icon: IconName; label: string; framed?: boolean;
}) {
  return (
    <button {...rest} type={type} aria-label={label} className={cx("nj-iconbtn", framed && "nj-iconbtn--framed", className)}>
      <Icon name={icon} />
    </button>
  );
}
