import { createBrowserRouter, createMemoryRouter, Navigate, Outlet, useLocation } from "react-router";
import type { RouteObject } from "react-router";
import { setUnauthorizedHandler } from "../api/client";
import { RequireRole } from "../auth/RequireRole";
import { SignIn } from "../auth/SignIn";
import { useMe } from "../auth/useMe";
import { Account } from "../pages/Account";
import { Home } from "../pages/Home";
import { NotFound } from "../pages/NotFound";
import { Users } from "../pages/Users";
import { Shell } from "./Shell";

/** Everything inside needs a session: no `me` means sign in, and come back to this path. */
function RequireAuth() {
  const { data: me, isPending } = useMe();
  const loc = useLocation();
  if (isPending) return null;
  if (!me) return <Navigate replace to={`/sign-in?next=${encodeURIComponent(loc.pathname + loc.search)}`} />;
  return <Outlet />;
}

const routes: RouteObject[] = [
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
