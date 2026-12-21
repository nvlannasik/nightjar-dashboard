import { ApiError } from "./client";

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
  invalid_username: () => "That username is not valid.",
  invalid_email: () => "That email address is not valid.",
  invalid_role: () => "That role is not valid.",
  weak_password: () => "Use a password of 12 to 128 characters.",
  csrf: () => "Your session changed. Try again.",
  forbidden: () => "You don’t have access to do that.",
};

const capitalise = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** What to show for a failed call. `override` maps a code to context-specific copy. */
export function describe(e: unknown, override: Record<string, string> = {}): string {
  if (!(e instanceof ApiError)) return "Cannot reach the agent.";
  return override[e.code] ?? COPY[e.code]?.(e) ?? capitalise(e.message);
}
