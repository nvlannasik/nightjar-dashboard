import { useState } from "react";
import { IconButton } from "../../ui/button";
import { Field, Input } from "../../ui/field";

/**
 * A proposed password in a text field the admin may change, with a button that copies it. It is shown here and nowhere
 * else: the words are told to the person by the admin, and the page never logs, stores or addresses it.
 */
export function PasswordField({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  }
  // A refused copy is for everyone to read; "Copied" only for a screen reader (the icon says it).
  const seen = copied === "no" ? "nj-small" : "nj-sr";
  return (
    <Field label={label} help="Give it to them yourself. It is not shown again." error={error}>
      {(a) => (
        <>
          <div className="nj-inputline">
            <Input {...a} className="nj-mono" name="password" type="text" value={value} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              onChange={(e) => { onChange(e.target.value); setCopied(null); }} required />
            <IconButton framed icon={copied === "yes" ? "cleared" : "copy"} label="Copy the password" onClick={() => void copy()} />
          </div>
          <span className={seen} role="status">{copied === "yes" ? "Copied" : copied === "no" ? "Could not copy. Select the text and copy it." : ""}</span>
        </>
      )}
    </Field>
  );
}
