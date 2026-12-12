"use client";

import { Button } from "@heroui/react";
import { ChevronLeft, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { lossListHref } from "../_lib/loss-period";

// CD-17 detail: back to the list with the same period, the breadcrumb, and ปรับยอด — kept on phone too (§8).
export function DetailHeader({ name, search, onAdjust }: Readonly<{ name: string | null; search: string; onAdjust: (() => void) | null }>) {
  const router = useRouter();

  return (
    <header className="flex items-center gap-2 border-b border-line-hairline pb-3">
      <Button isIconOnly variant="ghost" aria-label="กลับไปของหาย" onPress={() => router.push(lossListHref(search))}>
        <ChevronLeft aria-hidden size={20} />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <nav aria-label="ตำแหน่งหน้า" className="truncate text-small text-text-muted">
          {name ? `ของหาย › ${name}` : "ของหาย"}
        </nav>
        {name ? <h1 className="truncate text-title">{name}</h1> : null}
      </div>
      {onAdjust ? (
        <Button size="sm" variant="secondary" onPress={onAdjust}>
          <SlidersHorizontal aria-hidden size={16} />
          ปรับยอด
        </Button>
      ) : null}
    </header>
  );
}
