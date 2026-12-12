import { ChevronLeft } from "lucide-react";
import Link from "next/link";

// Board page head (Screen.dc.html PAGES.report): back, breadcrumb, title.
export function ReportHeader({ title }: Readonly<{ title: string }>) {
  return (
    <div className="flex items-center gap-2 border-b border-line-hairline pb-3">
      <Link href="/pos/reservations/events" aria-label="ย้อนกลับ" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-press">
        <ChevronLeft aria-hidden size={20} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <nav aria-label="ตำแหน่งหน้า" className="text-small text-text-muted">การจอง › อีเวนต์ › รายงาน</nav>
        {/* Wraps on a phone: an ellipsis would cut the date off. */}
        <h1 className="text-heading break-words md:text-title">{title}</h1>
      </div>
    </div>
  );
}
