import { Tooltip as Base } from "@base-ui/react/tooltip";
import { cloneElement, useId, useState, type ReactElement, type ReactNode } from "react";

const WAIT_MS = 350;

/**
 * What a mark cannot say in its place: the exact time under "12m", the numbers under a day's bar. It is
 * shown on hover after a short wait and on focus at once, hidden with Escape, and the element it wraps
 * is described by it while it shows (Base UI draws the tip but does not tie it, so the tie is here).
 * It adds no element around the child.
 *
 * Never the only place of something a touch user needs: a touch screen has no hover, and nothing here
 * is shown without a focus. Whatever matters is also in the element's own name or text.
 */
export function Tip({ content, children }: { content: ReactNode; children: ReactElement<{ "aria-describedby"?: string }> }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const own = children.props["aria-describedby"];
  const trigger = open ? cloneElement(children, { "aria-describedby": own ? `${own} ${id}` : id }) : children;
  return (
    <Base.Root open={open} onOpenChange={setOpen}>
      <Base.Trigger render={trigger} delay={WAIT_MS} closeDelay={0} />
      <Base.Portal>
        <Base.Positioner sideOffset={8}>
          <Base.Popup id={id} role="tooltip" className="nj-tip">{content}</Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
