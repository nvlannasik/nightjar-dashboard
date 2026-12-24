import { Dialog as Base } from "@base-ui/react/dialog";
import { useRef, type ReactNode } from "react";

const FIELD = "input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea:not(:disabled)";

/**
 * A modal sheet. Escape and a press outside close it (a press that starts inside and ends outside,
 * as in selecting text, does not), the page's scroll is locked, and the focus goes back to what opened
 * it. It starts on the first field, or on the sheet itself when there is none, so a screen reader
 * hears the title before a button.
 */
export function Dialog({ open, onOpenChange, title, lede, children }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; lede?: ReactNode; children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Base.Root open={open} onOpenChange={onOpenChange}>
      <Base.Portal>
        <Base.Backdrop className="nj-scrim" />
        <Base.Popup
          ref={popup}
          className="nj-dialog"
          initialFocus={() => popup.current?.querySelector<HTMLElement>(FIELD) ?? popup.current}
        >
          <Base.Title>{title}</Base.Title>
          {lede && <Base.Description>{lede}</Base.Description>}
          {children}
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}
