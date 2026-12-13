import { buttonVariants } from "@heroui/react";
import { ChartColumn } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

// P-6: a report that will not load by retrying says why, with the way back.
export function ReportRefusal({ title, reason }: Readonly<{ title: string; reason: string | null }>) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card bg-surface-card px-6 py-12 text-center">
      <ChartColumn aria-hidden size={32} className="text-text-faint" />
      <h2 className="text-subhead">{title}</h2>
      {reason === null ? null : <p className="text-small text-text-muted">{reason}</p>}
      <Link href="/pos/reservations/events" className={cn(buttonVariants({ variant: "secondary" }), "mt-2")}>
        กลับไปหน้าอีเวนต์
      </Link>
    </div>
  );
}
