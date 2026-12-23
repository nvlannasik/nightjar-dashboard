/**
 * Saves `text` as a file the browser downloads, from a Blob URL (a `data:` URL would need
 * nothing from the CSP either, but a Blob has no size ceiling). The URL is revoked after the
 * click has been handled: revoking in the same task can cancel the download in some browsers.
 */
export function downloadText(filename: string, text: string, type = "text/markdown;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 250);
}
