import { QueryClient } from "@tanstack/react-query";

/** How long a failed read waits before it asks again, by itself. */
export const RETRY_MS = 60_000;

// One client for the app, because the API client reads the cached `me` (CSRF token) and clears
// it on a 401 without being inside React. retry: false — a failed call is shown, not replayed.
// networkMode "always": the default pauses a read while the browser thinks it is offline, and a
// pause is neither data nor an error, so a page said "Loading…" or "still firing" for ever (and
// a click replayed itself hours later). Here an offline read fails at once and the page says so;
// refetchOnReconnect and the error interval below bring it back. gcTime is an hour so that Back
// after a long read still finds the page it left; a new sign-in empties the cache (SignIn.tsx).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      networkMode: "always",
      refetchOnReconnect: true,
      gcTime: 60 * 60_000,
      refetchInterval: (q) => (q.state.status === "error" ? RETRY_MS : false),
    },
    // A mutation that carries a password (sign-in, first and new password) is gone with its dialog, not kept for the default 5 minutes.
    mutations: { networkMode: "always", gcTime: 0 },
  },
});
