"use client";

import { Button, Drawer, Dropdown, Menu } from "@heroui/react";
import { useState, type ReactNode } from "react";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";
import { cn } from "@/lib/utils/cn";

export interface ActionMenuItem {
  id: string;
  label: string;
  hint?: string;
  danger?: boolean;
}

interface ActionMenuProps {
  /** The menu's accessible name: "ขยายเวลา" · "เพิ่มเติม". */
  title: string;
  trigger: ReactNode;
  triggerLabel?: string;
  variant: "primary" | "secondary" | "ghost";
  iconOnly?: boolean;
  items: ActionMenuItem[];
  onAction: (id: string) => void;
}

function ItemText({ item }: Readonly<{ item: ActionMenuItem }>) {
  return (
    <span className={cn("flex w-full items-center justify-between gap-4", item.danger && "text-text-danger")}>
      <span>{item.label}</span>
      {item.hint ? <span className="text-small text-text-muted">{item.hint}</span> : null}
    </span>
  );
}

// bk ·5 / ·32: a popover menu; pos390 ·8 / ·9: the same items in a bottom sheet.
export function ActionMenu({ title, trigger, triggerLabel, variant, iconOnly, items, onAction }: Readonly<ActionMenuProps>) {
  const phone = useMedia(PHONE_QUERY);
  const [sheet, setSheet] = useState(false);
  const button = (onPress?: () => void) => (
    <Button size="sm" variant={variant} isIconOnly={iconOnly} aria-label={triggerLabel} onPress={onPress}>
      {trigger}
    </Button>
  );
  const textOf = (item: ActionMenuItem) => (item.hint ? `${item.label} ${item.hint}` : item.label);

  if (!phone) {
    return (
      <Dropdown.Root>
        {button()}
        <Dropdown.Popover placement="bottom end">
          <Dropdown.Menu aria-label={title} onAction={(key) => onAction(String(key))}>
            {items.map((item) => (
              <Dropdown.Item key={item.id} id={item.id} textValue={textOf(item)}>
                <ItemText item={item} />
              </Dropdown.Item>
            ))}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown.Root>
    );
  }
  return (
    <>
      {button(() => setSheet(true))}
      <Drawer.Backdrop isOpen={sheet} onOpenChange={setSheet}>
        <Drawer.Content placement="bottom">
          <Drawer.Dialog aria-label={title}>
            <Menu aria-label={title} onAction={(key) => { setSheet(false); onAction(String(key)); }}>
              {items.map((item) => (
                <Menu.Item key={item.id} id={item.id} textValue={textOf(item)} className="min-h-11">
                  <ItemText item={item} />
                </Menu.Item>
              ))}
            </Menu>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </>
  );
}
