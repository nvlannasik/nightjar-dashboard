import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { setForbidden, useForbidden } from "../api/forbidden";
import { useMe } from "../auth/useMe";
import { Forbidden } from "../pages/Forbidden";
import { Finder } from "./Finder";
import { Rail } from "./Rail";
import { setSignOutError, useSignOutError } from "./signOut";
import { Tabs } from "./Tabs";

/** The frame of every page: the sidebar, the sheet the page prints itself on, and the phone's tabs. */
export function Shell() {
  const { data: me } = useMe();
  const { pathname, key } = useLocation();
  const forbidden = useForbidden();
  const signOutError = useSignOutError();

  // A shared 403 clears with the page: on the next navigation, and when the shell goes (or the next
  // sign-in flashes Forbidden for a render). So does a sign-out error nobody can still be looking at.
  useEffect(() => { setForbidden(false); }, [key]);
  useEffect(() => () => { setForbidden(false); setSignOutError(""); }, []);

  // A new page is said once, in words, to a screen reader: focus stays where the click was, and a
  // title change alone is silent. Only a move to another path: filters and hashes are the same page.
  const [said, setSaid] = useState("");
  const was = useRef<string | null>(null);
  useEffect(() => {
    if (was.current !== null && was.current !== pathname) setSaid(document.title.replace(/ · Nightjar$/, ""));
    was.current = pathname;
  }, [pathname]);

  if (!me) return null;
  return (
    <>
      <a className="nj-skip" href="#main">Skip to content</a>
      <div className="nj-sr" aria-live="polite">{said}</div>
      <div className="nj-app">
        <Rail me={me} pathname={pathname} />
        <main id="main" className="nj-sheet">
          {/* Said here, above the page, wherever the sign-out was started. */}
          {signOutError && <div className="nj-stale" role="alert"><p>{signOutError}</p></div>}
          {forbidden ? <Forbidden /> : <Outlet />}
        </main>
        <Tabs pathname={pathname} role={me.user.role} />
      </div>
      <Finder me={me} />
    </>
  );
}
