import { useEffect } from "react";
import { useLocation } from "react-router";

/**
 * Scrolls to the element the address's hash names, once per navigation, when `ready` turns true:
 * a page whose panels arrive with its data cannot be scrolled by the browser on load. A hash that
 * cannot be decoded is tried as written; one that names no element does nothing. Following the
 * same link again is a new navigation (a new `key`) and scrolls again; a refetch is not.
 */
export function useHashScroll(ready: boolean): void {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (!ready || hash.length < 2) return;
    let id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* a stray % : the raw text is the best guess */ }
    document.getElementById(id)?.scrollIntoView();
  }, [ready, hash, key]);
}
