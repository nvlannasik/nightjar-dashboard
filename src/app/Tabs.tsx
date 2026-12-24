import { Link } from "react-router";
import { Icon, type IconName } from "../ui/icon";
import type { Role } from "../api/client";
import { groupsFor, TABS, tabOf } from "./nav";

const MORE = { to: "/more", label: "More", icon: "more" as IconName };

/** The phone's bottom bar: the few places that are always at hand, then More for the rest. */
export function Tabs({ pathname, role }: { pathname: string; role: Role }) {
  const here = tabOf(pathname);
  const dests = TABS.map((to) => groupsFor(role).flatMap((g) => g.items).find((d) => d.to === to)).filter((d) => d !== undefined);
  return (
    <nav className="nj-tabs" aria-label="Primary">
      {[...dests, MORE].map((d) => (
        <Link key={d.to} to={d.to} aria-current={here === d.to ? "page" : undefined}><Icon name={d.icon} />{d.label}</Link>
      ))}
    </nav>
  );
}
