/** A link to a host name from an Ingress: only a plain host name is one ("*", a wildcard or a scheme is text). */
export const hostHref = (host: string): string | null => (/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(host) ? safeHref(`https://${host}`) : null);

/** A link built from data is followed only when it is http(s): `javascript:` is text. */
export function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}
