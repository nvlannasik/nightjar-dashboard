import { createBrowserRouter, createMemoryRouter, Navigate, Outlet, ScrollRestoration, useLocation } from "react-router";
import type { RouteObject } from "react-router";
import { setUnauthorizedHandler } from "../api/client";
import { describe } from "../api/messages";
import { RequireRole } from "../auth/RequireRole";
import { SignIn } from "../auth/SignIn";
import { useMe } from "../auth/useMe";
import { Button } from "../ui/old/button";
import { useBare } from "./useBare";
import { Account } from "../pages/Account";
import { Digests } from "../pages/Digests";
import { Incident } from "../pages/Incident";
import { Incidents } from "../pages/Incidents";
import { Overview } from "../pages/Overview";
import { NotFound } from "../pages/NotFound";
import { Postmortem, DraftFile } from "../pages/Postmortem";
import { Postmortems } from "../pages/Postmortems";
import { Users } from "../pages/Users";
import { Shell } from "./Shell";

/** /auth/me failed for a reason that is not "signed out": say why, never show sign-in for it. */
function Unreachable({ error }: { error: unknown }) {
  useBare();
  return (
    <div className="pane">
      <main id="main">
        <section className="signin">
          <h1>Cannot open the dashboard</h1>
          <p className="signin-lede">{describe(error)} Your session is not affected.</p>
          {/* A reload, not a refetch: a challenge in front of the agent can only run in a page load. */}
          <Button className="w-full" onClick={() => window.location.reload()}>Reload this page</Button>
        </section>
      </main>
    </div>
  );
}

/** Everything inside needs a session: no `me` means sign in, and come back to this path. */
function RequireAuth() {
  const { data: me, isPending, isError, error } = useMe();
  const loc = useLocation();
  if (isPending) return null;
  if (me) return <Outlet />;
  // A 5xx or a network failure is not a 401: it must not look like being signed out.
  if (isError) return <Unreachable error={error} />;
  return <Navigate replace to={`/sign-in?next=${encodeURIComponent(loc.pathname + loc.search + loc.hash)}`} />;
}

// A render error in a page lands here, inside the shell: the rail stays, and only the page area
// is replaced. Without it the router's default would blank the whole app.
function PageError() {
  return (
    <div className="doc" role="alert">
      <title>This page could not be drawn · Nightjar</title>
      <h1>This page could not be drawn.</h1>
      <p className="meta">Reloading may fix it. The rest of the dashboard still works.</p>
      <p><Button variant="outline" onClick={() => window.location.reload()}>Reload this page</Button></p>
    </div>
  );
}

// An error in the shell itself (the rail, the session) lands here, above everything: ours, not the
// router's default screen with a stack trace. PageError, below it, keeps the rail for page errors.
function ShellError() {
  useBare();
  return (
    <div className="pane">
      <main id="main">
        <section className="signin" role="alert">
          <title>The dashboard could not be drawn · Nightjar</title>
          <h1>The dashboard could not be drawn.</h1>
          <p className="signin-lede">Reloading may fix it. Your session is not affected.</p>
          <Button className="w-full" onClick={() => window.location.reload()}>Reload this page</Button>
        </section>
      </main>
    </div>
  );
}

// A new page starts at its top, and Back returns to where it was. Outside framework mode
// ScrollRestoration renders no script (it would break the CSP); the browser run checks that too.
function Root() {
  return <><Outlet /><ScrollRestoration /></>;
}

const routes: RouteObject[] = [
  {
    element: <Root />,
    errorElement: <ShellError />,
    children: [
      { path: "/sign-in", element: <SignIn /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <Shell />,
            // Pathless, so the boundary sits UNDER the shell: an errorElement on the shell's own
            // route would replace the rail too.
            children: [{
              errorElement: <PageError />,
              children: [
                { index: true, element: <Overview /> },
                { path: "incidents", element: <Incidents /> },
                { path: "incidents/:id", element: <Incident /> },
                { path: "incidents/:id/postmortem", element: <Postmortem /> },
                { path: "incidents/:id/postmortem.md", element: <DraftFile /> },
                { path: "postmortems", element: <Postmortems /> },
                { path: "digests", element: <Digests /> },
                { path: "users", element: <RequireRole min="admin"><Users /></RequireRole> },
                { path: "account", element: <Account /> },
                { path: "*", element: <NotFound /> },
              ],
            }],
          },
        ],
      },
    ],
  },
];

/** `entries` makes a memory router (tests); without it, the browser's history. */
export function createAppRouter(entries?: string[]) {
  const router = entries ? createMemoryRouter(routes, { initialEntries: entries }) : createBrowserRouter(routes);
  // A 401 from any call: leave for sign-in, remembering where we were.
  setUnauthorizedHandler(() => {
    // RequireAuth navigates to the same address when `me` is cleared: whichever comes first wins,
    // and the other finds the reader already on /sign-in. Both keep the hash.
    const { pathname, search, hash } = router.state.location;
    if (pathname === "/sign-in") return;
    void router.navigate(`/sign-in?next=${encodeURIComponent(pathname + search + hash)}`, { replace: true });
  });
  return router;
}
