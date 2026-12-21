import { useEffect } from "react";

/** No chrome: body.bare is the one-column grid (atlas.css). For sign-in and the unreachable notice. */
export function useBare(): void {
  useEffect(() => {
    document.body.classList.add("bare");
    return () => document.body.classList.remove("bare");
  }, []);
}
