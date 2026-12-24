// The reader's calendar day, worked out in one place.
const pad = (n: number) => String(n).padStart(2, "0");

/** The reader's calendar day as an address writes it: "2026-12-23". */
export const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const sameDay = (a: Date, b: Date): boolean => ymd(a) === ymd(b);

/** The reader's day as a count of days, to subtract: 0 is today, 1 is yesterday. */
export const dayNo = (d: Date): number => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
