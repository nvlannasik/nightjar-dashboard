import { cn } from "../lib/utils";

// 2.75rem like the sign-in field it descends from; font 16px on touch is in atlas.css's
// coarse-pointer block (iOS zooms the page on a focused input under 16px).
export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-md border border-solid border-input bg-card px-3 font-[family-name:inherit] text-base text-foreground " +
          "placeholder:text-muted-foreground disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}
