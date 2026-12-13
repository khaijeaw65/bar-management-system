import { Check, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { StepItem, StepNumber } from "../_lib/steps";

interface StepRailProps {
  items: StepItem[];
  isPhone: boolean;
  onGo: (step: StepNumber) => void;
}

const CIRCLE: Record<StepItem["state"], string> = {
  current: "border-accent bg-accent text-text-on-accent",
  done: "border-transparent bg-success-bg text-success-fg",
  warn: "border-transparent bg-warning-bg text-warning-fg",
  todo: "border-line text-text-muted",
};

function StepCircle({ item }: Readonly<{ item: StepItem }>) {
  return (
    <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border text-small font-bold", CIRCLE[item.state])}>
      {item.state === "done" ? <Check aria-hidden size={16} /> : null}
      {item.state === "warn" ? <TriangleAlert aria-hidden size={16} /> : null}
      {item.state === "current" || item.state === "todo" ? item.n : null}
    </span>
  );
}

// F1 vertical stepper (✓ / ● / ⚠, tap any step — none blocks); a 4-column bar on a phone (phone · 390).
export function StepRail({ items, isPhone, onGo }: Readonly<StepRailProps>) {
  const button = (item: StepItem) => ({
    "aria-label": `ขั้น ${item.n} · ${item.title} · ${item.sub}`,
    "aria-current": item.state === "current" ? ("step" as const) : undefined,
    "data-state": item.state,
    onClick: () => onGo(item.n),
  });

  if (isPhone) {
    return (
      <nav aria-label="ขั้นตอนปิดกะ" className="grid grid-cols-4 gap-1 rounded-card border border-line bg-surface-card p-2.5">
        {items.map((item) => (
          <button key={item.n} type="button" {...button(item)} className="flex min-w-0 flex-col items-center gap-1 rounded-btn text-center">
            <StepCircle item={item} />
            <span className={cn("w-full truncate text-label", item.state === "todo" ? "text-text-muted" : "text-text-body")}>{item.short}</span>
          </button>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="ขั้นตอนปิดกะ" className="flex w-55 shrink-0 flex-col gap-1 rounded-card border border-line bg-surface-card p-2.5 xl:w-65">
      {items.map((item) => (
        <button
          key={item.n}
          type="button"
          {...button(item)}
          className={cn("flex items-start gap-2.5 rounded-btn p-2.5 text-left", item.state === "current" && "bg-surface-raised")}
        >
          <StepCircle item={item} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className={cn("text-body-strong", item.state === "todo" ? "text-text-muted" : "text-text-body")}>{item.title}</b>
            <span className={cn("text-small", item.state === "warn" ? "text-warning-fg" : "text-text-faint")}>{item.sub}</span>
          </span>
        </button>
      ))}
      <span className="mt-auto px-1 py-1.5 text-small text-text-faint">แตะขั้นใดก็ได้เพื่อไปที่ขั้นนั้น · ไม่มีขั้นไหนบังคับ</span>
    </nav>
  );
}
