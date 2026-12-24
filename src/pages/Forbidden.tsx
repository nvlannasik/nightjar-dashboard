import { useLocation } from "react-router";
import { destOf } from "../app/nav";
import { ROLE_WORD, rolesFrom } from "../auth/roles";
import { useMe } from "../auth/useMe";
import { LinkButton } from "../ui/button";
import { PageHead } from "../ui/page";
import { Perch, Scene } from "../ui/scene";

/** What a page says when the role may not open it. The words come from the destination's own entry in nav.ts. */
export function Forbidden() {
  const { pathname } = useLocation();
  const { data: me } = useMe();
  const dest = destOf(pathname);
  const title = dest && dest.min !== "read_only" ? `Only ${rolesFrom(dest.min)} can open ${dest.label}.` : "You cannot open this page.";
  const role = me ? ROLE_WORD[me.user.role] : null;
  // An admin has nobody above them to ask.
  const who = role ? `You are signed in as ${/^[aeiou]/.test(role) ? "an" : "a"} ${role}.` : "";
  const lede = role ? (me?.user.role === "admin" ? who : `${who} An admin can change your role.`) : undefined;
  return (
    <>
      <PageHead crumbs={[dest?.label ?? "No access"]} title="No access" />
      <Scene title={title} lede={lede} foot={<LinkButton to="/" kind="primary">Back to the overview</LinkButton>}>
        <Perch units={[]} label="" bird="asleep" />
      </Scene>
    </>
  );
}
