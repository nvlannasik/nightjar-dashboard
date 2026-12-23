import { Fragment, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError, call, ME_KEY } from "../api/client";
import { describe } from "../api/messages";
import { setForbidden, useForbidden } from "../api/forbidden";
import { setSessionEnded } from "../api/session";
import { Forbidden } from "../pages/Forbidden";
import type { Role } from "../api/client";
import { atLeast, useMe } from "../auth/useMe";
import { useOpenCount } from "../api/queries";
import { fmtOpen } from "../lib/format";
import { IconBolt, IconClose, IconIncidents, IconMenu, IconOverview, IconPeople, IconPostmortem, IconRepeat } from "./icons";
import { THEMES, useTheme } from "./theme";
import type { Theme } from "./theme";

type Item = { to: string; label: string; icon: React.ReactNode; end?: boolean; /** Carries the count of incidents firing now. */ firing?: true };
// A draft lives under /incidents/:id but belongs to Postmortems: the entry says what it matches.
const isDraft = (p: string) => /^\/incidents\/[^/]+\/postmortem(\/|$)/.test(p);
const current = (n: Item, p: string) =>
  n.to === "/postmortems" ? p === n.to || isDraft(p)
    : n.to === "/incidents" ? (p === n.to || p.startsWith(`${n.to}/`)) && !isDraft(p)
      : n.end ? p === n.to : p === n.to || p.startsWith(`${n.to}/`);
type Group = { label: string; min: Role; items: Item[] };

// Monitor for everyone; Agent for developer and up (no destinations until 4d, so it is not
// drawn); Admin for admin. The rail only hides what the role cannot open — the API is the check.
const GROUPS: Group[] = [
  { label: "Monitor", min: "read_only", items: [
    { to: "/", label: "Overview", icon: <IconOverview />, end: true },
    { to: "/incidents", label: "Incidents", icon: <IconIncidents />, firing: true },
    { to: "/postmortems", label: "Postmortems", icon: <IconPostmortem /> },
    { to: "/digests", label: "Daily digests", icon: <IconRepeat /> },
  ] },
  { label: "Agent", min: "developer", items: [] },
  { label: "Admin", min: "admin", items: [{ to: "/users", label: "Users", icon: <IconPeople /> }] },
];

const THEME_LABEL: Record<Theme, string> = { auto: "Auto", light: "Light", dark: "Dark" };

function Brand() {
  return (
    <NavLink className="brand" to="/">
      <span className="brand-mark" aria-hidden="true"><IconBolt /></span>
      <span translate="no">nightjar</span>
    </NavLink>
  );
}

export function Shell() {
  const { data: me } = useMe();
  const [theme, setTheme] = useTheme();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { pathname, key } = useLocation();
  const toggle = useRef<HTMLInputElement>(null);
  const forbidden = useForbidden();
  const [signOutError, setSignOutError] = useState("");
  // Nothing for zero, while loading or when the read failed: a stale or missing count must not read as "all quiet".
  const open = useOpenCount();
  const firing = open.data && !open.isError && open.data.count > 0 ? fmtOpen(open.data) : null;
  // A failed read is shown as unread, not as zero: a quiet "?" with no tone.
  const unread = open.isError;

  // The drawer is a checkbox (the TS dashboard's script-free disclosure); in an SPA nothing
  // reloads, so picking a destination has to close it by hand (and a shared 403 clears with the page).
  // Keyed on the navigation, not the path: choosing Incidents from a filtered list goes to the path
  // it is on, and the drawer still has to close.
  useEffect(() => {
    if (toggle.current) toggle.current.checked = false;
    setForbidden(false);
  }, [key]);

  // A new page is said once, in words, to a screen reader: focus stays where the click was, and a
  // title change alone is silent. Only a move to another path: filters and hashes are the same page.
  const [said, setSaid] = useState("");
  const was = useRef<string | null>(null);
  useEffect(() => {
    if (was.current !== null && was.current !== pathname) setSaid(document.title.replace(/ · Nightjar$/, ""));
    was.current = pathname;
  }, [pathname]);

  // A shared 403 must not outlive the shell, or the next sign-in flashes Forbidden for a render.
  useEffect(() => () => setForbidden(false), []);

  if (!me) return null;
  const role = me.user.role;

  async function signOut() {
    setSignOutError("");
    try {
      await call(api.POST("/auth/logout"));
    } catch (e) {
      // 401 means the session is already gone, which is what sign-out wanted. Anything else is a
      // refusal: the session is still valid, so stay put and say so instead of faking it.
      if (!(e instanceof ApiError && e.status === 401)) {
        setSignOutError(`Could not sign out. ${describe(e)}`);
        return;
      }
    }
    // A 401 on the logout call marked the session as ended; the reader meant to leave.
    setSessionEnded(false);
    qc.clear();
    qc.setQueryData(ME_KEY, null);
    void navigate("/sign-in", { replace: true });
  }

  const nav = GROUPS.filter((g) => g.items.length > 0 && atLeast(role, g.min)).map((g, i) => (
    <Fragment key={g.label}>
      <p className="rail-group" id={`rail-g${i}`}>{g.label}</p>
      <ul aria-labelledby={`rail-g${i}`}>
        {g.items.map((n) => (
          <li key={n.to}>
            {/* The count is part of the link's name, not a second thing to announce. */}
            <Link to={n.to} aria-current={current(n, pathname) ? "page" : undefined}
              aria-label={n.firing ? (firing ? `${n.label}, ${firing} firing now` : unread ? `${n.label}, the number firing could not be read` : undefined) : undefined}>
              {n.icon}<span className="lbl">{n.label}</span>
              {n.firing && firing && <span className="rail-count" aria-hidden="true">{firing}</span>}
              {n.firing && unread && <span className="rail-count" data-unread="" aria-hidden="true">?</span>}
            </Link>
          </li>
        ))}
      </ul>
    </Fragment>
  ));

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className="sr-only" aria-live="polite">{said}</div>
      <input ref={toggle} type="checkbox" id="nav-open" className="nav-state" aria-label="Navigation menu" />
      <header className="topbar">
        <label className="nav-toggle" htmlFor="nav-open" aria-hidden="true">
          <span className="nav-toggle-open"><IconMenu /></span>
          <span className="nav-toggle-close"><IconClose /></span>
        </label>
        <Brand />
      </header>
      <label className="nav-scrim" htmlFor="nav-open" aria-hidden="true" />
      <header className="rail">
        <Brand />
        <nav aria-label="Primary">{nav}</nav>
        <div className="rail-foot">
          <div className="theme" role="group" aria-label="Colour theme">
            {THEMES.map((t) => (
              <button key={t} type="button" aria-pressed={t === theme} onClick={() => setTheme(t)}>
                {THEME_LABEL[t]}
              </button>
            ))}
          </div>
          <div className="rail-session">
            <NavLink className="rail-note" to="/account" aria-label={`Account, ${me.user.username}`}>
              {me.user.username} · {role.replace("_", " ")}
            </NavLink>
            <form className="signout" onSubmit={(e) => { e.preventDefault(); void signOut(); }}>
              <button type="submit"><span className="lbl">Sign out</span></button>
            </form>
          </div>
        </div>
      </header>
      <div className="pane">
        <main id="main">
          {signOutError && <p className="formerror" role="alert">{signOutError}</p>}
          {forbidden ? <Forbidden /> : <Outlet />}
        </main>
      </div>
    </>
  );
}
