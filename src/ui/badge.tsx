import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils";

// A word on a quiet ground. No tone ramp here: nothing in this app is severity yet, and colour
// is spent on state marks (the dot in .state) and the accent, not on badges.
const badgeVariants = cva("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium leading-none", {
  variants: {
    variant: {
      default: "bg-muted text-foreground",
      strong: "bg-muted font-bold text-foreground",
    },
  },
  defaultVariants: { variant: "default" },
});

export type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
