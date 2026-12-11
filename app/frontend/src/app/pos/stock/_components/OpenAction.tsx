import type { StockListItem } from "@bar/contracts";
import { Button } from "@heroui/react";
import { PackageOpen } from "lucide-react";
import type { ContainerOpener } from "../_hooks/useContainerOpen";
import { hasContainer, type OpenState } from "../_lib/open-copy";

interface OpenActionProps {
  item: StockListItem;
  state: OpenState;
  opener: ContainerOpener;
  canOpen: boolean;
  size?: "sm" | "md";
}

/** The button column (P-4): the button on openable rows for holders of inventory:open_container, else the note. */
export function OpenAction({ item, state, opener, canOpen, size = "md" }: Readonly<OpenActionProps>) {
  if (!state.openable || !hasContainer(item)) return state.note ? <span className="text-small text-text-faint">{state.note}</span> : null;
  if (!canOpen) return null;
  return (
    <Button variant="secondary" size={size} isDisabled={opener.pendingId === item.id} onPress={() => opener.open(item)}>
      <PackageOpen size={16} aria-hidden />
      เปิดของใหม่
    </Button>
  );
}
