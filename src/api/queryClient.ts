import { QueryClient } from "@tanstack/react-query";

// One client for the app, because the API client reads the cached `me` (CSRF token) and clears
// it on a 401 without being inside React. retry: false — a failed call is shown, not replayed.
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
