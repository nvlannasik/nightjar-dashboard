import { useState } from "react";

/** A confirm button takes no press for this long after its dialog opens: a double tap on the button that opened it lands on it. */
export const CONFIRM_AFTER_MS = 600;

/**
 * For a dialog's confirm button: the returned function says whether a press may count yet. Call it first in the
 * button's handler and do nothing when it says no. The clock starts when the dialog mounts, so a dialog that is
 * mounted only while it is open starts it at the right moment.
 */
export function useConfirmGuard(): () => boolean {
  const [opened] = useState(() => Date.now());
  return () => Date.now() - opened >= CONFIRM_AFTER_MS;
}
