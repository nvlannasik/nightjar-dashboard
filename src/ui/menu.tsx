import { Menu as Base } from "@base-ui/react/menu";
import { IconButton } from "./button";
import { Icon, type IconName } from "./icon";

export type MenuItem = { label: string; icon?: IconName; onSelect: () => void; disabled?: boolean } | "line";

/**
 * The actions of one row, behind its "more" button, which is the trigger and takes `label` for its name
 * ("More for bob"). Arrows move, Enter chooses, Escape closes; a disabled item is reached and says so
 * (aria-disabled) instead of vanishing, so nobody wonders where it went.
 */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  return (
    <Base.Root>
      <Base.Trigger render={<IconButton icon="more" label={label} />} />
      <Base.Portal>
        <Base.Positioner align="end" sideOffset={6}>
          <Base.Popup className="nj-menu">
            {items.map((it, i) =>
              it === "line" ? (
                <Base.Separator key={i} className="nj-menu__line" />
              ) : (
                <Base.Item key={i} className="nj-menu__item" disabled={it.disabled} onClick={it.onSelect}>
                  {it.icon && <Icon name={it.icon} />}
                  {it.label}
                </Base.Item>
              ),
            )}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
