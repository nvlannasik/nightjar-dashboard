import { useSignOut } from "../app/signOut";
import { groupsFor, TABS } from "../app/nav";
import { ROLE_WORD } from "../auth/roles";
import { useMe } from "../auth/useMe";
import { Icon } from "../ui/icon";
import { PageHead, Page, Section } from "../ui/page";
import { Links } from "../ui/rows";
import { Scene } from "../ui/scene";

/** Every destination of the role that has no tab, by group, then the reader's own: the account and the way out. */
export function More() {
  const { data: me } = useMe();
  const signOut = useSignOut();
  if (!me) return null;
  const { role, display_name, username } = me.user;
  const groups = groupsFor(role).map((g) => ({ ...g, items: g.items.filter((d) => !TABS.includes(d.to)) })).filter((g) => g.items.length > 0);
  return (
    <>
      <PageHead crumbs={["More"]} />
      <Scene title="Everything else" />
      <Page>
        <div className="nj-more">
          {groups.map((g) => (
            <Section key={g.label} title={g.label}>
              <Links items={g.items.map((d) => ({ label: d.label, to: d.to, icon: d.icon, note: <Icon name="next" /> }))} />
            </Section>
          ))}
          <Section title="You">
            <Links items={[
              { label: display_name || username, to: "/account", icon: "account", note: ROLE_WORD[role] },
              { label: "Sign out", icon: "sign-out", onClick: () => void signOut() },
            ]} />
          </Section>
        </div>
      </Page>
    </>
  );
}
