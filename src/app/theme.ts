import { useSyncExternalStore } from "react";

export type Theme = "auto" | "light" | "dark";
export const THEMES: readonly Theme[] = ["auto", "light", "dark"];
const KEY = "nj-theme";

// Every storage touch is in try/catch: private windows, blocked site data and thumbnail
// capture all make localStorage throw, and the page must still render and still switch theme
// for the session.
export function readTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}

// The page's own attribute is the one place the choice is kept in memory: the account page and the finder
// both read and write it, and they cannot disagree. The phone's bar (theme-color) is the night in both
// schemes, so there is nothing to switch there.
export function applyTheme(t: Theme): void {
  const root = document.documentElement;
  if (t === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", t);
}

export function saveTheme(t: Theme): void {
  try {
    if (t === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    /* not persisted; still applied */
  }
}

const subs = new Set<() => void>();
const current = (): Theme => {
  const v = document.documentElement.getAttribute("data-theme");
  return v === "light" || v === "dark" ? v : "auto";
};

export function setTheme(t: Theme): void {
  applyTheme(t);
  saveTheme(t);
  subs.forEach((f) => f());
}

export const useTheme = (): [Theme, (t: Theme) => void] => [
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, current, () => "auto"),
  setTheme,
];
