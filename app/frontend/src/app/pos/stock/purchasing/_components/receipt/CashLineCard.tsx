import { Button } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { formatTHB } from "@/lib/utils/format";
import { FormField } from "../FormField";
import { Picker, type PickerOption } from "../Picker";
import { unitLabel } from "../../_lib/labels";
import { moneyInput } from "../../_lib/money";
import type { CashLine, ItemInfo, LineErrors } from "../../_lib/receipt-form";

export const EXPENSE = "expense";

interface CashLineCardProps {
  line: CashLine;
  index: number;
  errors: LineErrors;
  options: PickerOption[];
  items: ItemInfo[];
  disabled: boolean;
  removable: boolean;
  onChange: (patch: Partial<Pick<CashLine, "pick" | "qty" | "description" | "total">>) => void;
  onRemove: () => void;
}

// cash-buy line: a stock item (qty in its unit + ราคารวม) or an expense (รายละเอียด + ราคารวม) — P-8.
export function CashLineCard({ line, index, errors, options, items, disabled, removable, onChange, onRemove }: Readonly<CashLineCardProps>) {
  const n = index + 1;
  const picked = line.pick === EXPENSE ? "ค่าใช้จ่าย (ไม่นับสต็อก)" : line.pick ? `${line.pick.name} · ${unitLabel(line.pick)}` : null;
  const total = moneyInput(line.total);

  return (
    <li className="grid grid-cols-1 gap-3 border-b border-line-hairline px-3.5 py-3 md:grid-cols-4 md:items-start">
      <Picker label={`รายการ บรรทัด ${n}`} hideLabel placeholder="เลือกรายการสต็อก หรือ ค่าใช้จ่าย" value={picked} options={options} error={errors.pick} isDisabled={disabled}
        onPick={(id) => onChange({ pick: id === EXPENSE ? EXPENSE : (items.find((item) => item.inventoryItemId === id) ?? null) })} />
      {line.pick === EXPENSE ? (
        <FormField label={`รายละเอียด บรรทัด ${n}`} hideLabel placeholder="รายละเอียด" value={line.description} error={errors.description} isDisabled={disabled} onChange={(description) => onChange({ description })} />
      ) : (
        <FormField label={`จำนวน บรรทัด ${n}`} hideLabel numeric placeholder="จำนวน" suffix={line.pick ? unitLabel(line.pick) : undefined} value={line.qty} error={errors.qty} isDisabled={disabled || line.pick === null} onChange={(qty) => onChange({ qty })} />
      )}
      <FormField label={`ราคารวม บรรทัด ${n}`} hideLabel numeric prefix="฿" placeholder="ราคารวม" value={line.total} error={errors.price} isDisabled={disabled} onChange={(value) => onChange({ total: value })} />
      <div className="flex items-center justify-end gap-2 md:pt-2">
        <span className="text-body-strong tabular-nums">{total ? formatTHB(total) : "—"}</span>
        {removable ? (
          <Button isIconOnly size="sm" variant="ghost" aria-label={`ลบบรรทัด ${n}`} isDisabled={disabled} onPress={onRemove}>
            <Trash2 aria-hidden size={16} />
          </Button>
        ) : null}
      </div>
    </li>
  );
}
