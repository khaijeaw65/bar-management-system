import { Button, Skeleton } from "@heroui/react";
import { CircleCheck, RotateCw, Send } from "lucide-react";
import type { Restock } from "../_hooks/useRestock";
import { InfoLine } from "./InfoLine";
import { RestockRow } from "./RestockRow";
import { RestockSearch } from "./RestockSearch";

interface StepRestockProps {
  restock: Restock;
  isSending: boolean;
  isLocked: boolean;
  onSend: () => void;
}

function sendLabel(restock: Restock): string {
  const { ticked, sent } = restock.summary;
  if (ticked === 0 && sent > 0) return `ส่งแล้ว ${sent} รายการ`;
  return `ส่งเข้ารายการต้องสั่ง (${ticked})`;
}

// ③ low stock → the reorder list (AC 9). A load error stays in this card; the rest of the page works.
export function StepRestock({ restock, isSending, isLocked, onSend }: Readonly<StepRestockProps>) {
  if (restock.items.isError) {
    return (
      <div className="flex flex-col items-start gap-2.5">
        <span className="text-small text-text-danger">โหลดรายการสต็อกไม่สำเร็จ</span>
        <Button variant="secondary" onPress={() => void restock.items.refetch()}>
          <RotateCw aria-hidden size={16} />
          ลองอีกครั้ง
        </Button>
      </div>
    );
  }
  if (restock.items.isPending) return <Skeleton aria-label="กำลังโหลดรายการสต็อก" className="h-24 w-full rounded-btn" />;
  const { rows, summary } = restock;
  return (
    <div className="flex flex-col gap-3">
      {summary.low === 0 && rows.length === 0 ? <InfoLine icon={CircleCheck} text="ไม่มีของถึงเกณฑ์เตือน — เพิ่มรายการเองได้ด้านล่าง" /> : null}
      {rows.length > 0 ? (
        <ul aria-label="ของใกล้หมด" className="overflow-hidden rounded-btn border border-line">
          {rows.map((item) => (
            <RestockRow
              key={item.id}
              item={item}
              isTicked={restock.isTicked(item.id)}
              isSent={restock.isSent(item.id)}
              isDisabled={isLocked}
              onToggle={(on) => restock.toggle(item.id, on)}
            />
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-start gap-2.5">
        <RestockSearch query={restock.query} results={restock.results} isDisabled={isLocked} onQuery={restock.setQuery} onAdd={restock.add} />
        <Button variant="secondary" isPending={isSending} isDisabled={isLocked || isSending || summary.ticked === 0} onPress={onSend}>
          <Send aria-hidden size={16} />
          {sendLabel(restock)}
        </Button>
      </div>
      {summary.sent > 0 ? <InfoLine icon={CircleCheck} text={`ส่งแล้ว ${summary.sent} รายการ — ไปอยู่ในหน้า ต้องสั่ง (จัดซื้อ)`} /> : null}
    </div>
  );
}
