import { useEffect, useId, useRef } from "react";
import { cn } from "../../lib/utils";

// A native modal <dialog>, not Radix: @radix-ui/react-dialog pulls in react-remove-scroll-bar,
// which injects a <style> element, and the old CSP refused it (it now allows inline styles; this
// dialog stays until the pages move to the new one). The platform gives the rest for free: showModal() makes
// the rest of the page inert, Esc closes it, and closing returns focus to the opener. The
// backdrop is the ::backdrop pseudo-element; a click on it lands on the <dialog> itself (the
// visible card is the inner div), which is how a backdrop click is told from a click inside.
// The page's scroll lock is CSS (`html:has(dialog:modal)` in atlas.css).
export function Dialog({
  open, onClose, title, description, className, children,
}: {
  open: boolean; onClose: () => void; title: string; description: string;
  className?: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // A press that starts inside the card and ends on the backdrop is a text selection or a drag
  // that overshot, not a dismissal: only a press that also STARTED on the backdrop closes.
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-d`}
      onClose={onClose}
      onMouseDown={(e) => { pressedBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (pressedBackdrop.current && e.target === e.currentTarget) e.currentTarget.close(); pressedBackdrop.current = false; }}
      className={cn(
        "m-auto w-[min(26rem,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto rounded-lg border border-solid " +
          "border-[var(--border)] bg-card p-0 text-foreground shadow-[var(--shadow-md)] backdrop:bg-[rgba(9,12,18,.5)]",
        className,
      )}
    >
      {open && (
        <div className="p-6">
          <h2 id={`${id}-t`} className="m-0 mb-1 font-[family-name:var(--font-display)] text-[length:var(--fs-lg)] font-semibold text-foreground after:content-none">
            {title}
          </h2>
          <p id={`${id}-d`} className="m-0 mb-4 text-sm text-muted-foreground">{description}</p>
          {children}
        </div>
      )}
    </dialog>
  );
}
