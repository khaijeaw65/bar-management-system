import { Button } from "@heroui/react";
import { Minus, Plus } from "lucide-react";
import { formatTHB } from "@/lib/utils/format";

interface QtyRowProps {
  qty: number;
  max: number;
  maxPerOrder: number;
  maxPerPhone: number;
  total: string;
  onChange: (qty: number) => void;
}

/** The seat stepper with the caps under it, and the total. */
export function QtyRow({ qty, max, maxPerOrder, maxPerPhone, total, onChange }: Readonly<QtyRowProps>) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-label text-text-muted">จำนวน</span>
        <div className="flex items-center gap-3">
          <Button isIconOnly variant="secondary" aria-label="ลดจำนวน" isDisabled={qty <= 1} onPress={() => onChange(qty - 1)}>
            <Minus aria-hidden className="size-4" />
          </Button>
          <output aria-label="จำนวน" className="min-w-6 text-center text-subhead tabular-nums">
            {qty}
          </output>
          <Button isIconOnly variant="secondary" aria-label="เพิ่มจำนวน" isDisabled={qty >= max} onPress={() => onChange(qty + 1)}>
            <Plus aria-hidden className="size-4" />
          </Button>
        </div>
        <span className="text-small text-text-muted">
          สูงสุด {maxPerOrder} ใบต่อครั้ง · {maxPerPhone} ใบต่อเบอร์ต่องาน
        </span>
      </div>
      <div className="flex flex-col items-end gap-1">
        <span className="text-small text-text-muted">รวม</span>
        <output aria-label="ยอดรวม" className="text-title text-text-body tabular-nums">
          {formatTHB(total)}
        </output>
      </div>
    </div>
  );
}
