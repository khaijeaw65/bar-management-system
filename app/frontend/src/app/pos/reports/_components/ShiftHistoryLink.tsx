"use client";

import { buttonVariants } from "@heroui/react";
import { History } from "lucide-react";
import Link from "next/link";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { cn } from "@/lib/utils/cn";

// BRIEF-133 P-2: beside the รายงาน h1, for shift:manage only (the history route is gated the same way).
export function ShiftHistoryLink() {
  const { can } = usePermissions();
  if (!can("shift:manage")) return null;
  return (
    <Link href="/pos/reports/shifts" className={cn(buttonVariants({ variant: "secondary" }), "shrink-0")}>
      <History aria-hidden size={16} />
      ประวัติกะ
    </Link>
  );
}
