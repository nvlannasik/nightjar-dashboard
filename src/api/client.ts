import createClient from "openapi-fetch";
import type { Middleware } from "openapi-fetch";
import type { components, paths } from "./schema";
import { setForbidden } from "./forbidden";
import { setSessionEnded } from "./session";
import { queryClient } from "./queryClient";

export type User = components["schemas"]["User"];
export type Me = components["schemas"]["Me"];
export type Role = components["schemas"]["Role"];

// Mirrors auth/useMe.ts; kept here so this module does not import a React hook module.
export const ME_KEY = ["me"] as const;

/** An API refusal: status, the machine code, and the message to show the user as written. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

let onUnauthorized: () => void = () => {};
/** The router registers how to leave for /sign-in?next=… (see app/router.tsx). */
export const setUnauthorizedHandler = (f: () => void): void => {
  onUnauthorized = f;
};

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);
// Calls whose 401 is an answer to the call itself, not "your session ended".
const OWN_401 = new Set(["/auth/me", "/auth/login"]);

const middleware: Middleware = {
  onRequest({ request }) {
    if (!SAFE.has(request.method)) {
      const me = queryClient.getQueryData<Me | null>(ME_KEY);
      if (me) request.headers.set("X-CSRF-Token", me.csrf_token);
    }
    return request;
  },
  async onResponse({ response, request }) {
    if (response.status !== 401 && response.status !== 403) return;
    const path = new URL(request.url).pathname.replace(/^\/api\/v1/, "");
    const body = (await response.clone().json().catch(() => null)) as { error?: { code?: unknown } } | null;
    // A body is whatever the other end sent: a code that is not a string is no code.
    const code = typeof body?.error?.code === "string" ? body.error.code : undefined;
    if (response.status === 403) {
      // A stale CSRF token is not a permission problem: refetch `me` (it carries the token) and
      // let the caller show "try again". A 403 with the API's own code is shared: the page area
      // shows Forbidden. One without it (an HTML challenge page from in front of the agent) is not
      // a permission: describe() says what it is.
      // A refused write (a demoted admin who decides) is the caller's to show where it was made; `me` is read again, and the roles follow.
      if (code === "csrf" || (code && !SAFE.has(request.method))) void queryClient.invalidateQueries({ queryKey: ME_KEY });
      else if (code) setForbidden(true);
      return;
    }
    if (OWN_401.has(path)) return;
    // Only an ended session redirects. A wrong current password on /auth/password is also a
    // 401 (invalid_credentials), and sending that user to sign-in would throw away what they typed.
    if (code !== "unauthenticated") return;
    // Only while someone is signed in: a 401 that arrives after signing out is the sign-out answering, not a session ending.
    if (queryClient.getQueryData(ME_KEY)) setSessionEnded(true);
    queryClient.setQueryData(ME_KEY, null);
    onUnauthorized();
  },
};

/** The API's own longest budget is 30 s; a read with no answer by then is not coming. */
export const READ_TIMEOUT_MS = 45_000;

// A relative baseUrl would break outside a browser (Request needs an absolute URL), and fetch is
// looked up at call time so tests can stub it. A dropped Wi-Fi leaves a request open for minutes,
// and a page would show old data under "updates every 60s" all that time: a read is aborted after
// READ_TIMEOUT_MS and fails like any other. A write is not: whether it ran is not for a timer to
// decide. The timer is left to fire after the answer: aborting a finished request does nothing,
// and one still reading its body stops.
export const api = createClient<paths>({
  baseUrl: new URL("/api/v1", globalThis.location.origin).href,
  fetch: (req) => {
    if (!SAFE.has(req.method)) return globalThis.fetch(req);
    const stop = new AbortController();
    setTimeout(() => stop.abort(new DOMException("The request timed out.", "TimeoutError")), READ_TIMEOUT_MS);
    return globalThis.fetch(new Request(req, { signal: AbortSignal.any([req.signal, stop.signal]) }));
  },
});
api.use(middleware);

type Result<T> = { data?: T; error?: unknown; response: Response };

/** Unwraps an openapi-fetch result: the data, or an ApiError carrying the API's own message. */
export async function call<T>(p: Promise<Result<T>>): Promise<T> {
  const { data, error, response } = await p;
  if (response.ok) return data as T;
  const e = (error as { error?: { code?: unknown; message?: unknown } } | undefined)?.error;
  const ra = Number(response.headers.get("Retry-After"));
  throw new ApiError(
    response.status,
    typeof e?.code === "string" ? e.code : "error",
    typeof e?.message === "string" ? e.message : `Request failed (${response.status})`,
    ra > 0 ? ra : undefined,
  );
}
