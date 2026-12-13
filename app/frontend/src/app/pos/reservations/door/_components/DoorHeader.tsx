import type { PublicEvent } from "@bar/contracts";
import { Chip } from "@heroui/react";

// Board page head (PAGES.door): crumb, title, and the running event's badge.
export function DoorHeader({ running }: Readonly<{ running: PublicEvent | undefined }>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-hairline pb-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <nav aria-label="ตำแหน่งหน้า" className="text-small text-text-muted">การจอง › ตรวจตั๋ว</nav>
        <h1 className="text-heading break-words md:text-title">ตรวจตั๋วที่ประตู (สำรอง)</h1>
      </div>
      {running === undefined ? null : (
        <Chip size="sm" variant="soft" color="success">
          {/* 390 drops the title: the picker right below already names it. */}
          <span>
            <span className="hidden md:inline">{`${running.title} `}</span>
            <span>กำลังดำเนินการ</span>
          </span>
        </Chip>
      )}
    </div>
  );
}
