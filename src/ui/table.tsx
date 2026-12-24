import type { ComponentProps } from "react";
import { cx } from "../lib/cx";

// Every ARIA role is declared: under 600px the stylesheet changes `display` on the table's elements, and a
// browser then drops the implicit roles (the old table said so too). `label` is the table's name.
export function Table({ label, fixed = false, widths, children }: { label: string; fixed?: boolean; widths?: string[]; children: React.ReactNode }) {
  return (
    <div className="nj-scroll">
      <table role="table" aria-label={label} className={cx("nj-table", fixed && "nj-table--fixed")}>
        {widths && <colgroup>{widths.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>}
        {children}
      </table>
    </div>
  );
}
export const TableHeader = (p: ComponentProps<"thead">) => <thead role="rowgroup" {...p} />;
export const TableBody = (p: ComponentProps<"tbody">) => <tbody role="rowgroup" {...p} />;
export const TableRow = (p: ComponentProps<"tr">) => <tr role="row" {...p} />;

const kind = ({ num, act }: { num?: boolean; act?: boolean }) => cx((num || act) && "nj-num", act && "nj-table__act");

export function TableHead({ num, act, className, ...p }: ComponentProps<"th"> & { num?: boolean; act?: boolean }) {
  return <th scope="col" role="columnheader" className={cx(kind({ num, act }), className)} {...p} />;
}
/** The first cell of every row: it names the row, and the phone puts it on top. */
export const TableRowHead = (p: ComponentProps<"th">) => <th scope="row" role="rowheader" {...p} />;
export function TableCell({ label, num, act, className, ...p }: ComponentProps<"td"> & { label: string; num?: boolean; act?: boolean }) {
  return <td role="cell" data-label={label} className={cx(kind({ num, act }), className)} {...p} />;
}
