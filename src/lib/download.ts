/**
 * Saves `text` as a file the browser downloads, from a Blob URL (a `data:` URL would need
 * nothing from the CSP either, but a Blob has no size ceiling). The URL is revoked 40 s after
 * the click, as FileSaver.js does: iOS Safari asks before it saves, and a URL revoked while the
 * question is open saves nothing. Revoking in the same task cancels it in some browsers too.
 */
export function downloadText(filename: string, text: string, type = "text/markdown;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 40_000);
}
