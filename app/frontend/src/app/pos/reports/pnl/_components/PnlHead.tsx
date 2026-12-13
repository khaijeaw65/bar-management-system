import Link from "next/link";
import type { ReactNode } from "react";
import { PnlSubNav } from "./PnlSubNav";

interface PnlHeadProps {
  title: string;
  action?: ReactNode;
}

// Board page head + sub-nav (CD-22 Screen.dc.html :51, TITLES :248): crumb "รายงาน › <title>", h1, the page's action.
export function PnlHead({ title, action }: Readonly<PnlHeadProps>) {
  return (
    <div className="flex flex-col gap-3 border-b border-line-hairline pb-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <nav aria-label="ตำแหน่งหน้า" className="truncate text-small text-text-muted">
            <Link href="/pos/reports" className="hover:text-text-primary">รายงาน</Link> › {title}
          </nav>
          <h1 className="truncate text-title">{title}</h1>
        </div>
        {action}
      </div>
      <PnlSubNav />
    </div>
  );
}
