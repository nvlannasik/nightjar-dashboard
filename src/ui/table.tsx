import { cn } from "../lib/utils";

// The frame, th and td styles are atlas.css's (.table-wrap, th, td): this is the markup.
// `data-stack` declares the phone form (caption above the value, from each cell's data-label);
// a table opts out of it by being given `phone="scroll"`, and that is a decision, not a default.
export function Table({
  className, phone = "stack", ...props
}: React.TableHTMLAttributes<HTMLTableElement> & { phone?: "stack" | "scroll" }) {
  return (
    <div className="table-wrap">
      <table className={cn(className)} data-stack={phone === "stack" ? "" : undefined} {...props} />
    </div>
  );
}
export const TableHeader = (p: React.HTMLAttributes<HTMLTableSectionElement>) => <thead {...p} />;
export const TableBody = (p: React.HTMLAttributes<HTMLTableSectionElement>) => <tbody {...p} />;
export const TableRow = (p: React.HTMLAttributes<HTMLTableRowElement>) => <tr {...p} />;
export const TableHead = (p: React.ThHTMLAttributes<HTMLTableCellElement>) => <th scope="col" {...p} />;
export const TableCell = ({ label, ...p }: React.TdHTMLAttributes<HTMLTableCellElement> & { label?: string }) => (
  <td data-label={label} {...p} />
);
