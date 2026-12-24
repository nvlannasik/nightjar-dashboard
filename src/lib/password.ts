import { PASSWORD_WORDS } from "./passwordWords";

export const WORDS_IN_PASSWORD = 4;
const NUMBER = 100; // two digits at the end

/** How many bits of guessing the proposal holds: four words drawn from the list, then a number of two digits. */
export const proposalBits = (): number => WORDS_IN_PASSWORD * Math.log2(PASSWORD_WORDS.length) + Math.log2(NUMBER);

/** A whole number below `n`, every one as likely as the others: a draw that falls in the uneven tail of 2^32 is thrown away, not folded with a modulo. */
export function randomBelow(n: number, fill: (a: Uint32Array) => void = (a) => { crypto.getRandomValues(a); }): number {
  const one = new Uint32Array(1);
  const limit = 2 ** 32 - (2 ** 32 % n);
  do fill(one); while (one[0]! >= limit);
  return one[0]! % n;
}

/**
 * A first password to give to a person: four words and two digits, joined with dashes ("amber-branch-quiet-moth-42").
 * At least 44 bits (47 with the list as it is), so that 12 to 128 characters is met by a long way and a person can read it out. It is only
 * proposed here: it is never logged, stored or put into an address.
 */
export function proposePassword(fill?: (a: Uint32Array) => void): string {
  const words = Array.from({ length: WORDS_IN_PASSWORD }, () => PASSWORD_WORDS[randomBelow(PASSWORD_WORDS.length, fill)]!);
  return [...words, String(randomBelow(NUMBER, fill)).padStart(2, "0")].join("-");
}
