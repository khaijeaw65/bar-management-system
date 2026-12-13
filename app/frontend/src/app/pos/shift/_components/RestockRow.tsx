import type { StockListItem } from "@bar/contracts";
import { Checkbox, Chip, Label } from "@heroui/react";
import { quantityText, statusWord } from "../_lib/restock";

interface RestockRowProps {
  item: StockListItem;
  isTicked: boolean;
  isSent: boolean;
  isDisabled: boolean;
  onToggle: (on: boolean) => void;
}

// ③ one stock row: unticked at first (PS7); a sent row stays ticked, locked and marked ส่งแล้ว (P-9).
export function RestockRow({ item, isTicked, isSent, isDisabled, onToggle }: Readonly<RestockRowProps>) {
  const label = `ต้องสั่ง ${item.name}`;
  const status = statusWord(item);
  return (
    <li className="flex items-center gap-3 border-b border-line-hairline px-3.5 py-2.5 last:border-b-0">
      <Checkbox aria-label={label} isSelected={isTicked} isDisabled={isDisabled || isSent} onChange={onToggle}>
        <Checkbox.Content aria-label={label}>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Label className="sr-only">{label}</Label>
        </Checkbox.Content>
      </Checkbox>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b title={item.name} className="truncate">
          {item.name}
        </b>
        <span className="truncate text-small text-text-faint">{quantityText(item)}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {isSent ? (
          <Chip size="sm" variant="soft" color="success">
            ส่งแล้ว
          </Chip>
        ) : null}
        {status ? (
          <Chip size="sm" variant="soft" color={item.status === "out" ? "danger" : "warning"}>
            {status}
          </Chip>
        ) : null}
      </div>
    </li>
  );
}
