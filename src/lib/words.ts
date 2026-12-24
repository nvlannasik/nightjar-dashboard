const NAMES = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** A small count in a sentence: a word up to ten, then digits. */
export const count = (n: number): string => NAMES[n - 1] ?? String(n);

/** What the Overview says first: how many are open and how many wait for a person. */
export function openSentence(open: number, waiting: number): string {
  if (open <= 0) return "All quiet. Nothing is open.";
  const are = `${count(open)} ${open === 1 ? "incident is" : "incidents are"} open`;
  if (waiting <= 0) return `${are}.`;
  if (waiting >= open) return `${are} and waiting for you.`;
  return `${are}. ${count(waiting)} ${waiting === 1 ? "is" : "are"} waiting for you.`;
}
