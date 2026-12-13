import type { RecurringExpense } from "@bar/contracts";
import { Chip } from "@heroui/react";
import { formatMonth } from "../../_lib/months";
import { thb } from "../../_lib/money";

// recurring·7: open templates of the category end today when it is deleted (R5).
export function ImpactTemplates({ templates }: Readonly<{ templates: readonly RecurringExpense[] }>) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-small text-text-muted">ค่าใช้จ่ายประจำในหมวดนี้</span>
      {templates.map((template) => (
        <div key={template.id} className="flex items-center justify-between gap-2 rounded-lg bg-bg-sunken p-2">
          <div className="flex min-w-0 flex-col">
            <b className="truncate">{`${template.name} ${thb(template.amount)} / เดือน`}</b>
            <span className="text-small text-text-muted">
              {template.status === "upcoming" ? `เริ่ม ${formatMonth(template.activeFrom.slice(0, 7))} · จะไม่ถูกนับ` : `ตั้งแต่ ${formatMonth(template.activeFrom.slice(0, 7))}`}
            </span>
          </div>
          <Chip size="sm" variant="soft" color="warning">จะสิ้นสุดวันนี้</Chip>
        </div>
      ))}
    </div>
  );
}
