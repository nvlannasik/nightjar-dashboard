import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

// shadcn's Button. `border-0 font-[family-name:inherit]` (and the explicit bg) are the price of leaving
// Tailwind's preflight out: the UA would otherwise paint buttonface grey in its own font. The
// ring is the page's own focus treatment — an outline OUTSIDE the element.
const buttonVariants = cva(
  "inline-flex items-center justify-center cursor-pointer whitespace-nowrap rounded-md font-[family-name:inherit] " +
    "font-semibold transition-colors disabled:cursor-default disabled:opacity-60 " +
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]",
  {
    variants: {
      variant: {
        // The one filled control on a page: brand ramp gradient, brand-tinted shadow.
        default:
          "border-0 bg-[linear-gradient(180deg,var(--brand-500),var(--brand-600))] text-primary-foreground " +
          "shadow-[0_1px_2px_color-mix(in_srgb,var(--brand-600)_40%,transparent)] hover:brightness-110",
        outline: "border border-solid border-input bg-card text-foreground hover:bg-muted",
      },
      size: {
        default: "h-10 px-4 text-sm",
        sm: "h-8 px-3 text-xs",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
