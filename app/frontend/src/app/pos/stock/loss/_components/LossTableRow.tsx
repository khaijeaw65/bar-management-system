"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import type { Route } from "next";
import type { LossRowView } from "../_lib/loss-copy";
import { StockBadge } from "../../_components/StockBadge";

const cell = "border-b border-line-hairline px-3 py-3 align-top";

// The whole row opens the detail; the name is also a link, so the keyboard reaches it.
export function LossTableRow({ row, href }: Readonly<{ row: LossRowView; href: Route }>) {
  const router = useRouter();

  return (
    <tr className="cursor-pointer hover:bg-surface-press" onClick={() => router.push(href)}>
      <th scope="row" className={cn(cell, "text-left font-normal")}>
        <Link href={href} className="flex min-w-0 flex-col gap-0.5" onClick={(event) => event.stopPropagation()}>
          <span data-name className="truncate text-body-strong text-text-body">
            {row.name}
          </span>
          {row.meta ? <span className="truncate text-small text-text-muted">{row.meta}</span> : null}
        </Link>
      </th>
      <td className={cn(cell, "tabular-nums text-text-muted")}>{row.opened}</td>
      <td className={cn(cell, "text-right tabular-nums")}>{row.used}</td>
      <td className={cn(cell, "text-right tabular-nums text-body-strong", row.danger ? "text-text-danger" : "text-text-body")}>
        {row.unexplained}
      </td>
      <td className={cn(cell, "text-right")}>
        <span className="block tabular-nums text-body-strong">{row.value}</span>
        {row.valueSub ? <span className="block text-small text-text-muted">{row.valueSub}</span> : null}
      </td>
      <td className={cell}>
        <div className="flex flex-wrap gap-1">
          {row.badges.length === 0 ? <span className="text-small text-text-muted">—</span> : null}
          {row.badges.map((badge) => (
            <StockBadge key={badge.label} tone={badge.tone} label={badge.label} />
          ))}
        </div>
      </td>
    </tr>
  );
}
