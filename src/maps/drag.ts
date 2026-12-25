import { createContext } from "react";

// A card is a link, and a browser sends `click` to a link at the end of a drag that began on it: dragging a card to see behind it
// would choose it. React Flow's own drag threshold decides whether a drag happened, not whether the click after it counts, so the
// end of the last drag is kept here and the card asks. One map on a page and both sides in one chunk: a module value is enough.
let lastDragEnd = 0;

export const markDragEnd = (): void => { lastDragEnd = Date.now(); };

// Long enough to cover the click that a pointer-up makes, short enough that a deliberate second click is not swallowed.
export const justDragged = (): boolean => Date.now() - lastDragEnd < 200;

/** A map of more than this many cards is one stop for the keyboard (the page's list or table has every card): its cards are not tab stops. */
export const MANY_CARDS = 12;

/** True inside a map of more than `MANY_CARDS` cards. */
export const Dense = createContext(false);
