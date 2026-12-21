import { cn } from "../lib/utils";

// A native <select>, styled like Input. shadcn's Radix Select is a popover listbox that needs
// pointer-capture APIs jsdom lacks and buys nothing on a four-option role menu; a native
// control is also the best phone UI there is.
export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-11 w-full rounded-md border border-solid border-input bg-card px-3 font-[family-name:inherit] text-base text-foreground " +
          "disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}
