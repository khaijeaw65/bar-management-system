"use client";

import type { TicketSearchRow } from "@bar/contracts";
import { Button, Chip } from "@heroui/react";
import { UserCheck } from "lucide-react";
import { maskedPhone } from "@/lib/utils/format";

interface SearchRowProps {
  row: TicketSearchRow;
  disabled: boolean;
  onCheckIn: (code: string) => void;
}

export function SearchRow({ row, disabled, onCheckIn }: Readonly<SearchRowProps>) {
  const used = row.checkedInAt !== null;
  return (
    <li className="flex items-center justify-between gap-3 border-b border-line-hairline px-3.5 py-3 last:border-b-0">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <b className="truncate">{row.buyerName}</b>
          <span className="shrink-0 text-small text-text-muted">{maskedPhone(row.phoneLast4)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-semibold tracking-caps tabular-nums">{row.shortCode}</span>
          <span data-tone={used ? "neutral" : "success"}>
            <Chip size="sm" variant="soft" color={used ? "default" : "success"}>{used ? "ใช้แล้ว" : "ใช้ได้"}</Chip>
          </span>
        </div>
      </div>
      {used ? null : (
        <Button variant="secondary" className="shrink-0" isDisabled={disabled} onPress={() => onCheckIn(row.shortCode)}>
          <UserCheck aria-hidden size={18} />
          เช็กอิน
        </Button>
      )}
    </li>
  );
}
