"use client";

import { buttonVariants } from "@heroui/react";
import { Wallet } from "lucide-react";
import Link from "next/link";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { cn } from "@/lib/utils/cn";

// P-7: beside the รายงาน h1, for finance:manage only. F⑤ (BRIEF-135) repoints it to /pos/reports/pnl.
export function PnlEntryLink() {
  const { can } = usePermissions();
  if (!can("finance:manage")) return null;
  return (
    <Link href="/pos/reports/pnl/expenses" className={cn(buttonVariants({ variant: "secondary" }), "shrink-0")}>
      <Wallet aria-hidden size={16} />
      กำไรขาดทุน · ค่าใช้จ่าย
    </Link>
  );
}
