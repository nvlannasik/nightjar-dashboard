const LETTER = /[\p{L}\p{N}]/u;
const parts = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The one letter in a person's circle: the first letter or number of the name, whole (a letter with its accent, a character of a script with no capitals), "?" for none. */
export function initials(name: string | null | undefined): string {
  for (const { segment } of parts.segment(name ?? "")) if (LETTER.test(segment)) return segment.toLocaleUpperCase();
  return "?";
}
