import { ApiError } from "./client";

const UNREACHABLE = "The agent is not reachable right now. Try again in a minute.";
const TOO_LARGE = "That is too long to send. Shorten it and try again.";

// The UI owns its copy: the API's `message` is for logs and curl users, written lowercase and
// terse. These are the sentences a person reads. A code not listed falls back to the API's
// message with its first letter capitalised, so a new server error is still shown, not lost.
const COPY: Record<string, (e: ApiError) => string> = {
  invalid_credentials: () => "Wrong username or password.",
  throttled: (e) => (e.retryAfter ? `Too many attempts, try again in ${e.retryAfter} s.` : "Too many attempts, try again shortly."),
  busy: (e) => `The server is busy, try again in ${e.retryAfter ?? 1} s.`,
  last_admin: () => "At least one active admin must remain.",
  username_taken: () => "That username is already taken.",
  email_taken: () => "That email address is already in use.",
  // The API's own 503: the agent answered, and a source it reads (the database) did not.
  unavailable: () => "The agent is running but could not read this. Try again in a minute.",
  // A cluster that does not answer: the agent's own reason, which names the cluster, so it is not capitalised as a sentence of ours would be.
  cluster_unreachable: (e) => `The agent could not read it: ${e.message}`,
  too_large: () => TOO_LARGE,
  invalid_username: () => "A username is 3–32 characters: lower-case letters, digits, “.”, “_” or “-”, starting with a letter or digit.",
  invalid_email: () => "That email address is not valid.",
  invalid_role: () => "That role is not valid.",
  weak_password: () => "Use a password of 12 to 128 characters.",
  csrf: () => "Your session changed. Try again.",
  forbidden: () => "You don’t have access to do that.",
};

// nginx's own error pages carry no API code (client.ts calls that "error"): the status says what happened.
// A 403 with no code is not the agent's: the site is behind Cloudflare, which can answer a background request with a challenge page.
const NO_CODE: Record<number, string> = { 403: "Something in front of the agent refused this request. Reload the page.", 413: TOO_LARGE, 502: UNREACHABLE, 503: UNREACHABLE, 504: UNREACHABLE };

const capitalise = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** What to show for a failed call. `override` maps a code to context-specific copy. */
export function describe(e: unknown, override: Record<string, string> = {}): string {
  if (!(e instanceof ApiError)) return "Cannot reach the agent.";
  return override[e.code] ?? COPY[e.code]?.(e) ?? (e.code === "error" ? NO_CODE[e.status] : undefined) ?? capitalise(e.message);
}
