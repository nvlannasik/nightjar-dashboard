import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "../lib/cx";
import { Icon } from "./icon";

type Aria = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

/** A label, a control, and the help or error under it, tied to the control by id. `invalid` marks a control whose fault is told elsewhere (under its neighbour). */
export function Field({ label, optional = false, help, error, invalid = false, children }: {
  label: string; optional?: boolean; help?: ReactNode; error?: ReactNode; invalid?: boolean; children: (a: Aria) => ReactNode;
}) {
  const id = useId();
  const described = [help && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ");
  return (
    <div className="nj-field">
      <label htmlFor={id}>{label}{optional && <> <span className="nj-muted">(optional)</span></>}</label>
      {children({ id, "aria-describedby": described || undefined, "aria-invalid": error || invalid ? true : undefined })}
      {help && <p className="nj-field__help" id={`${id}-h`}>{help}</p>}
      {error && <p className="nj-field__error" id={`${id}-e`} role="alert"><Icon name="failed" size={15} />{error}</p>}
    </div>
  );
}

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input {...rest} className={cx("nj-input", className)} />;
}

/**
 * One choice of a few, each with a sentence on what it means. Native radios: the arrow keys and the
 * group come with them. The name is the label alone; the help is the description.
 */
export function RadioCards<T extends string>({ legend, name, value, onChange, options }: {
  legend: string; name: string; value: T; onChange: (v: T) => void; options: { value: T; label: string; help: string }[];
}) {
  const id = useId();
  return (
    <fieldset className="nj-field">
      <legend>{legend}</legend>
      <div className="nj-radio">
        {options.map((o, i) => (
          <label key={o.value} htmlFor={`${id}-${i}`}>
            <input
              type="radio" id={`${id}-${i}`} name={name} value={o.value} checked={o.value === value}
              onChange={() => onChange(o.value)} aria-labelledby={`${id}-${i}-l`} aria-describedby={`${id}-${i}-h`}
            />
            <span className="nj-medium" id={`${id}-${i}-l`}>{o.label}</span>
            <small id={`${id}-${i}-h`}>{o.help}</small>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
