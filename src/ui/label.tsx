import { cn } from "../lib/utils";

// Sentence case, interface face at 500, muted: the TS dashboard's label rule.
export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-xs font-medium text-muted-foreground", className)} {...props} />;
}
