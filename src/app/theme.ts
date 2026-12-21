import { useState } from "react";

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

// The two theme-color values are literals because a <meta> attribute cannot read a custom
// property: they are --bg for each scheme (atlas.css), and index.html carries the same two.
// Change one place and change the other, or the phone's browser chrome stops matching the page.
const THEME_COLOR = { light: "#f3f4f8", dark: "#0c0e1a" } as const;

function applyThemeColor(t: Theme): void {
  // Auto: one meta per scheme, chosen by the browser. A choice: both metas say the chosen
  // colour and lose their media query, so the choice wins over the system scheme.
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m, i) => {
    const scheme = i === 0 ? "light" : "dark";
    m.content = t === "auto" ? THEME_COLOR[scheme] : THEME_COLOR[t];
    if (t === "auto") m.media = `(prefers-color-scheme: ${scheme})`;
    else m.removeAttribute("media");
  });
}

export function applyTheme(t: Theme): void {
  const root = document.documentElement;
  if (t === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", t);
  applyThemeColor(t);
}

export function saveTheme(t: Theme): void {
  try {
    if (t === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    /* not persisted; still applied */
  }
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, set] = useState<Theme>(readTheme);
  return [theme, (t) => { set(t); applyTheme(t); saveTheme(t); }];
}
