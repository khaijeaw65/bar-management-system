import type { Route } from "next";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

// Board page head (Screen.dc.html:82-91): back, breadcrumb, title, an optional badge.
export function PageHeader<T extends string>({ back, crumb, title, badge }: Readonly<{ back: Route<T>; crumb: string; title: string; badge?: ReactNode }>) {
  return (
    <div className="flex items-center gap-2 border-b border-line-hairline pb-3">
      <Link href={back} aria-label="ย้อนกลับ" className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-surface-press">
        <ChevronLeft aria-hidden size={20} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <nav aria-label="ตำแหน่งหน้า" className="truncate text-small text-text-muted">{crumb}</nav>
        <h1 className="truncate text-title">{title}</h1>
      </div>
      {badge}
    </div>
  );
}
