import { createBrowserRouter, createMemoryRouter, Navigate, Outlet, ScrollRestoration, useLocation } from "react-router";
import type { RouteObject } from "react-router";
import { setUnauthorizedHandler } from "../api/client";
import { RequireRole } from "../auth/RequireRole";
import { SignIn } from "../auth/SignIn";
import { useMe } from "../auth/useMe";
import { Button } from "../ui/button";
import { useBare } from "./useBare";
import { Account } from "../pages/Account";
import { Home } from "../pages/Home";
import { NotFound } from "../pages/NotFound";
import { Users } from "../pages/Users";
import { Shell } from "./Shell";

/** /auth/me failed for a reason that is not "signed out": say so, never show sign-in for it. */
function Unreachable({ retry, busy }: { retry: () => void; busy: boolean }) {
  useBare();
  return (
    <div className="pane">
      <main id="main">
        <section className="signin">
          <h1>Cannot reach the agent</h1>
          <p className="signin-lede">The dashboard could not get an answer from the API. Your session is not affected.</p>
          <Button className="w-full" disabled={busy} onClick={retry}>Try again</Button>
        </section>
      </main>
    </div>
  );
}

/** Everything inside needs a session: no `me` means sign in, and come back to this path. */
function RequireAuth() {
  const { data: me, isPending, isError, refetch, isFetching } = useMe();
  const loc = useLocation();
  if (isPending) return null;
  if (me) return <Outlet />;
  // A 5xx or a network failure is not a 401: it must not look like being signed out.
  if (isError) return <Unreachable retry={() => void refetch()} busy={isFetching} />;
  return <Navigate replace to={`/sign-in?next=${encodeURIComponent(loc.pathname + loc.search)}`} />;
}

// A new page starts at its top, and Back returns to where it was. Outside framework mode
// ScrollRestoration renders no script (it would break the CSP); the browser run checks that too.
function Root() {
  return <><Outlet /><ScrollRestoration /></>;
}

const routes: RouteObject[] = [
  {
    element: <Root />,
    children: [
      { path: "/sign-in", element: <SignIn /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <Shell />,
            children: [
              { index: true, element: <Home /> },
              { path: "users", element: <RequireRole min="admin"><Users /></RequireRole> },
              { path: "account", element: <Account /> },
              { path: "*", element: <NotFound /> },
            ],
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
    const { pathname, search } = router.state.location;
    if (pathname === "/sign-in") return;
    void router.navigate(`/sign-in?next=${encodeURIComponent(pathname + search)}`, { replace: true });
  });
  return router;
}
