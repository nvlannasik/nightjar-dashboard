import { Link } from "react-router";
import type { Me } from "../api/client";
import { useOpenCount } from "../api/queries";
import { ROLE_WORD } from "../auth/roles";
import { fmtOpen } from "../lib/format";
import { Bird, Wordmark } from "../ui/brand";
import { Icon } from "../ui/icon";
import { openFinder, shortcutLabel } from "./finder";
import { destOf, groupsFor } from "./nav";

/** The sidebar: the way to the finder, the destinations of the role, the account. From 960 px down the bar and the tabs stand in for it. */
export function Rail({ me, pathname }: { me: Me; pathname: string }) {
  const open = useOpenCount();
  const here = destOf(pathname)?.to;
  // Nothing for zero, while loading or when the read failed: a stale or missing count must not read as "all quiet".
  const shown = open.data && !open.isError && open.data.count > 0 ? fmtOpen(open.data) : null;
  // A failed read is shown as unread, not as zero: a quiet "?" with no tone.
  const unread = open.isError;
  const { role, display_name, username } = me.user;
  return (
    <header className="nj-rail">
      <Link className="nj-brand" to="/"><Bird width={34} /><Wordmark height={20} /></Link>
      <button className="nj-find" type="button" onClick={openFinder}><span>Find anything</span>{" "}<kbd>{shortcutLabel()}</kbd></button>
      {groupsFor(role).map((g) => (
        <nav className="nj-nav" aria-label={g.label} key={g.label}>
          <p aria-hidden="true">{g.label}</p>
          {g.items.map((d) => {
            const count = d.to === "/incidents";
            // The count is part of the link's name, not a second thing to announce.
            const name = count ? (shown ? `${d.label}, ${shown} open` : unread ? `${d.label}, the number open could not be read` : undefined) : undefined;
            return (
              <Link key={d.to} to={d.to} aria-current={here === d.to ? "page" : undefined} aria-label={name}>
                <Icon name={d.icon} /><span>{d.label}</span>
                {count && shown && <b className="nj-count" aria-hidden="true">{shown}</b>}
                {count && unread && <b className="nj-count" data-unread="" aria-hidden="true">?</b>}
              </Link>
            );
          })}
        </nav>
      ))}
      <nav className="nj-nav nj-nav--end" aria-label="You">
        <Link to="/account" aria-current={pathname === "/account" ? "page" : undefined}>
          <Icon name="account" /><span>{display_name || username}</span><small>{ROLE_WORD[role]}</small>
        </Link>
      </nav>
    </header>
  );
}
