import { lazy, Suspense } from "react";
import { createBrowserRouter, createMemoryRouter, Navigate, Outlet, ScrollRestoration, useLocation } from "react-router";
import type { RouteObject } from "react-router";
import { setUnauthorizedHandler } from "../api/client";
import { describe } from "../api/messages";
import { RequireRole } from "../auth/RequireRole";
import { SignIn } from "../auth/SignIn";
import { useMe } from "../auth/useMe";
import { Button } from "../ui/button";
import { PageHead } from "../ui/page";
import { SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { CannotOpen } from "./CannotOpen";
import { Account } from "../pages/Account";
import { AlertKey } from "../pages/AlertKey";
import { AlertMemory } from "../pages/AlertMemory";
import { Benchmark } from "../pages/Benchmark";
import { Conversation } from "../pages/Conversation";
import { Context } from "../pages/Context";
import { Conversations } from "../pages/Conversations";
import { Digests } from "../pages/Digests";
import { Harness } from "../pages/Harness";
import { HarnessGate } from "../pages/HarnessGate";
import { Incident } from "../pages/Incident";
import { Host } from "../pages/Host";
import { HostCluster } from "../pages/HostCluster";
import { Hosts } from "../pages/Hosts";
import { Incidents } from "../pages/Incidents";
import { Overview } from "../pages/Overview";
import { People } from "../pages/People";
import { More } from "../pages/More";
import { NotFound } from "../pages/NotFound";
import { Postmortem, DraftFile } from "../pages/Postmortem";
import { Postmortems } from "../pages/Postmortems";
import { Prompt } from "../pages/Prompt";
import { Skill } from "../pages/Skill";
import { Users } from "../pages/Users";
import { Shell } from "./Shell";

/** /auth/me failed for a reason that is not "signed out": say why, never show sign-in for it. */
function Unreachable({ error }: { error: unknown }) {
  // `me` asks again by itself every minute after a failure (queryClient.ts), so this page goes when the agent answers.
  return <CannotOpen title="The dashboard cannot open">{describe(error)} You are still signed in, and this page tries again every minute.</CannotOpen>;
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

// A render error in a page lands here, inside the shell: the sidebar stays, and only the page area is replaced.
// Without it the router's default would blank the whole app. A flat night and no bird: a bird that sleeps means
// that nothing is open, and this is not that.
function PageError() {
  return (
    <>
      <PageHead crumbs={["Error"]} title="This page could not be drawn" />
      <Scene role="alert" title="This page could not be drawn." lede="Reloading may fix it. The rest of the dashboard still works."
        actions={<Button kind="primary" onClick={() => window.location.reload()}>Reload this page</Button>} />
    </>
  );
}

// An error in the shell itself (the sidebar, the session) lands here, above everything: ours, not the
// router's default screen with a stack trace. PageError, below it, keeps the shell for page errors.
function ShellError() {
  return <CannotOpen title="The dashboard could not be drawn.">Reloading may fix it. You are still signed in.</CannotOpen>;
}

// A new page starts at its top, and Back returns to where it was. Outside framework mode
// ScrollRestoration renders no script (it would break the CSP); the browser run checks that too.
function Root() {
  return <><Outlet /><ScrollRestoration /></>;
}

// The wiring page is a chunk of its own, and its map another (E7): neither is in what every page loads. While the page comes, its head
// and its placeholders stand in its place. A chunk that does not come is a render error, and lands in PageError with the sidebar kept.
const Topology = lazy(() => import("../pages/Topology").then((m) => ({ default: m.Topology })));
const TopologyLoading = () => <><PageHead crumbs={["Topology"]} /><SceneBones label="Loading the topology" /></>;

const Cluster = lazy(() => import("../pages/Cluster").then((m) => ({ default: m.Cluster })));
const ClusterLoading = () => <><PageHead crumbs={["Cluster"]} /><SceneBones label="Loading the cluster page" /></>;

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
                { path: "nodes", element: <Hosts /> },
                { path: "nodes/c/:cluster", element: <HostCluster /> },
                { path: "nodes/h/:host", element: <Host /> },
                { path: "topology", element: <Suspense fallback={<TopologyLoading />}><Topology /></Suspense> },
                { path: "cluster", element: <Suspense fallback={<ClusterLoading />}><Cluster /></Suspense> },
                { path: "memory", element: <RequireRole min="developer"><AlertMemory /></RequireRole> },
                { path: "memory/alert", element: <RequireRole min="developer"><AlertKey /></RequireRole> },
                { path: "memory/threads", element: <RequireRole min="developer"><Conversations /></RequireRole> },
                { path: "memory/threads/:ts", element: <RequireRole min="developer"><Conversation /></RequireRole> },
                { path: "context", element: <RequireRole min="developer"><Context /></RequireRole> },
                { path: "context/:skill", element: <RequireRole min="developer"><Skill /></RequireRole> },
                { path: "harness", element: <RequireRole min="developer"><Harness /></RequireRole> },
                { path: "harness/:gate", element: <RequireRole min="developer"><HarnessGate /></RequireRole> },
                { path: "bench", element: <RequireRole min="developer"><Benchmark /></RequireRole> },
                { path: "prompt", element: <RequireRole min="developer"><Prompt /></RequireRole> },
                { path: "people", element: <RequireRole min="admin"><People /></RequireRole> },
                { path: "users", element: <RequireRole min="admin"><Users /></RequireRole> },
                { path: "account", element: <Account /> },
                { path: "more", element: <More /> },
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
