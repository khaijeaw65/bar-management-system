"use client";

import { Button, Chip } from "@heroui/react";
import { Check, Search } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { DoorResult, ResultTone } from "../_lib/result";

const BORDERS: Record<ResultTone, string> = {
  success: "border-success",
  danger: "border-danger",
  warning: "border-warning",
  neutral: "border-line",
};
const CHIPS = { success: "success", danger: "danger", warning: "warning", neutral: "default" } as const;

interface ResultCardProps {
  result: DoorResult;
  onNext: (code: string) => void;
  onSearch: () => void;
}

// door·2–5: the border colour and a text badge, never colour alone.
export function ResultCard({ result, onNext, onSearch }: Readonly<ResultCardProps>) {
  const { tone, badge, code, title, body, nextCode, offersSearch } = result;
  return (
    <div role="status" aria-label="ผลตรวจ" data-tone={tone} className={cn("flex flex-col gap-2.5 rounded-card border-2 p-4", BORDERS[tone])}>
      {badge === null ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <Chip size="sm" variant="soft" color={CHIPS[tone]}>{badge}</Chip>
          <span className="font-bold tracking-caps tabular-nums">{code}</span>
        </div>
      )}
      <p className="text-heading break-words">{title}</p>
      {body === null ? null : <p className="break-words text-text-muted">{body}</p>}
      {nextCode === null ? null : (
        <Button className="self-start" onPress={() => onNext(nextCode)}>
          <Check aria-hidden size={18} />
          ใบถัดไป ({nextCode})
        </Button>
      )}
      {offersSearch ? (
        <Button variant="secondary" className="self-start" onPress={onSearch}>
          <Search aria-hidden size={18} />
          ค้นชื่อแทน
        </Button>
      ) : null}
    </div>
  );
}
