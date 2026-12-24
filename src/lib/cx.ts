/** Joins class names, skipping what is false or empty: `cx("nj-btn", busy && "nj-turn")`. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
