import { cn } from "@/lib/utils/cn";
import type { WritableKind } from "../../_lib/form";

const OPTIONS: ReadonlyArray<{ value: WritableKind | "private"; label: string }> = [
  { value: "ticketed", label: "ขายตั๋ว" },
  { value: "open", label: "เปิดปกติ" },
  { value: "private", label: "ส่วนตัว" },
];

interface KindFieldProps {
  value: WritableKind;
  /** A published event keeps its kind (P-6). */
  locked: boolean;
  onChange: (kind: WritableKind) => void;
}

// The board's segmented control on native radios; ส่วนตัว only ever comes from a whole-bar booking.
export function KindField({ value, locked, onChange }: Readonly<KindFieldProps>) {
  return (
    <div className="flex flex-col gap-1.5">
      <span aria-hidden className="text-label text-text-muted">ชนิดอีเวนต์</span>
      <div role="radiogroup" aria-label="ชนิดอีเวนต์" aria-describedby="event-kind-hint" className="grid grid-cols-3 gap-1 rounded-btn bg-surface-input p-1">
        {OPTIONS.map((option) => {
          const off = locked || option.value === "private";
          return (
            <label
              key={option.value}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center rounded-btn text-small has-focus-visible:outline-2 has-focus-visible:outline-focus-ring",
                value === option.value && "bg-accent-soft-strong text-text-accent",
                off && "cursor-default opacity-50",
              )}
            >
              <input
                type="radio"
                name="event-kind"
                className="sr-only"
                checked={value === option.value}
                disabled={off}
                onChange={() => option.value !== "private" && onChange(option.value)}
              />
              {option.label}
            </label>
          );
        })}
      </div>
      <span id="event-kind-hint" className="text-small text-text-muted">มาจากการจองเหมาร้านเท่านั้น</span>
    </div>
  );
}
