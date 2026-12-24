import { useMutation } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { describe } from "../../api/messages";
import { Icon } from "../../ui/icon";
import { useConfirmGuard } from "../../ui/confirm";

export type Where = "username" | "email" | "password" | "top";

// The refusals that are about one field stand beside it; every other one (last_admin included) stands at the dialog's top.
const FIELD: Record<string, Where> = {
  invalid_username: "username", username_taken: "username", invalid_email: "email", email_taken: "email", weak_password: "password",
};

/** The API's refusal in words, and where in the dialog it belongs. */
export const faultOf = (e: unknown): { where: Where; text: string } => ({
  where: e instanceof ApiError ? FIELD[e.code] ?? "top" : "top",
  text: describe(e),
});

/**
 * One write from a dialog. The press is answered only 600 ms after the dialog opened (`useConfirmGuard`), and
 * not while the last one is out: a held key or a double tap sends one call. A refusal stays in `fault`, and
 * the next press (after the person has read it) sends again.
 */
export function useWrite(run: () => Promise<unknown>, onDone: () => void) {
  const may = useConfirmGuard();
  const m = useMutation({ retry: false, mutationFn: run });
  return {
    go: () => { if (may() && !m.isPending) m.mutate(undefined, { onSuccess: onDone }); },
    busy: m.isPending,
    fault: m.isError ? faultOf(m.error) : null,
  };
}

/** A refusal that is about no field, at the top of its dialog. */
export const Fault = ({ text }: { text: string }) => <div><p className="nj-field__error" role="alert"><Icon name="failed" size={15} />{text}</p></div>;
