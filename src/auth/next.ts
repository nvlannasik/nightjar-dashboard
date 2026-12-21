/**
 * Where to go after sign-in. Only a same-origin path: starts with "/", and is not "//host",
 * "/\host" (browsers read a backslash as a slash) or anything with a control character
 * (browsers drop tabs and newlines, so "/\t/host" is "//host" too).
 */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return "/";
  return next;
}
