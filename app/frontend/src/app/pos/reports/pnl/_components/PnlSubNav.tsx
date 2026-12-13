"use client";

import { Label, ListBox, Select, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { usePathname, useRouter } from "next/navigation";
import { useFinanceMonth } from "../_hooks/useFinanceMonth";
import { currentPage, PNL_PAGES, pnlHref } from "../_lib/sub-nav";

// P-1: desktop ToggleButtonGroup (HeroUI 3.2.6 has no SegmentedControl); below md a Select (board: > 3 sub-pages).
export function PnlSubNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { chosen, periodQuery } = useFinanceMonth();
  const current = currentPage(pathname);
  const go = (href: string) => {
    const page = PNL_PAGES.find((entry) => entry.href === href);
    if (page && page !== current) router.push(pnlHref(page, { month: chosen, period: periodQuery }));
  };

  return (
    <div className="min-w-0">
      <ToggleButtonGroup
        aria-label="หน้า"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[current.href]}
        onSelectionChange={(keys) => keys.forEach((key) => go(String(key)))}
        className="hidden md:inline-flex"
      >
        {PNL_PAGES.map((page) => (
          <ToggleButton key={page.href} id={page.href}>
            {page.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Select className="md:hidden" selectedKey={current.href} onSelectionChange={(key) => key !== null && go(String(key))}>
        <Label>หน้า</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {PNL_PAGES.map((page) => (
              <ListBox.Item key={page.href} id={page.href} textValue={page.label}>
                {page.label}
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
    </div>
  );
}
