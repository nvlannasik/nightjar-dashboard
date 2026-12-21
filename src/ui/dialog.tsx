import * as D from "@radix-ui/react-dialog";
import { cn } from "../lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

// Radix portals to <body>, outside the page's container, so the surface states its own tokens.
export function DialogContent({
  className, title, description, children, ...props
}: Omit<React.ComponentProps<typeof D.Content>, "title"> & { title: string; description: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-[rgba(9,12,18,.5)]" />
      <D.Content
        className={cn(
          "fixed left-1/2 top-1/2 z-[51] max-h-[calc(100vh-2rem)] w-[min(26rem,calc(100vw-2rem))] " +
            "-translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-solid " +
            "border-[var(--border)] bg-card p-6 text-foreground shadow-[var(--shadow-md)]",
          className,
        )}
        {...props}
      >
        <D.Title className="m-0 mb-1 font-[family-name:var(--font-display)] text-[length:var(--fs-lg)] font-semibold">
          {title}
        </D.Title>
        <D.Description className="m-0 mb-4 text-sm text-muted-foreground">{description}</D.Description>
        {children}
      </D.Content>
    </D.Portal>
  );
}
