import { cn } from "../lib/utils";

// The frame, th and td styles are atlas.css's (.table-wrap, th, td): this is the markup.
// `data-stack` declares the phone form (caption above the value, from each cell's data-label);
// a table opts out of it by being given `phone="scroll"`, and that is a decision, not a default.
// The explicit ARIA roles are the TS rule: the phone form changes `display` on table elements,
// which destroys the implicit table roles, so the whole chain is declared (every level or none).
export function Table({
  className, phone = "stack", ...props
}: React.TableHTMLAttributes<HTMLTableElement> & { phone?: "stack" | "scroll" }) {
  return (
    <div className="table-wrap">
      <table role="table" className={cn(className)} data-stack={phone === "stack" ? "" : undefined} {...props} />
    </div>
  );
}
export const TableHeader = (p: React.HTMLAttributes<HTMLTableSectionElement>) => <thead role="rowgroup" {...p} />;
export const TableBody = (p: React.HTMLAttributes<HTMLTableSectionElement>) => <tbody role="rowgroup" {...p} />;
export const TableRow = (p: React.HTMLAttributes<HTMLTableRowElement>) => <tr role="row" {...p} />;
export const TableHead = (p: React.ThHTMLAttributes<HTMLTableCellElement>) => <th scope="col" role="columnheader" {...p} />;
export const TableCell = ({ label, ...p }: React.TdHTMLAttributes<HTMLTableCellElement> & { label?: string }) => (
  <td role="cell" data-label={label} {...p} />
);
