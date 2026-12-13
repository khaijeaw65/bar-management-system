"use client";

import { Button } from "@heroui/react";
import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils/cn";
import { usePublicVenue } from "../_hooks/usePublicSite";
import { publicNavItems } from "../_lib/public-nav";
import { PublicNavSheet } from "./PublicNavSheet";

/** The public site's bar (board `showPub`): the venue name home, the nav on a wide screen, a menu button on a phone. */
export function PublicHeader() {
  // A venue that is loading or failed leaves the name out; the page below shows its own error.
  const venue = usePublicVenue();
  const items = publicNavItems(usePathname());
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="sticky top-0 z-(--z-sticky) h-14 border-b border-line-hairline bg-bg-sunken">
      <div className="mx-auto flex size-full max-w-5xl items-center gap-4 px-4 md:px-8">
        {venue.data ? (
          <Link href="/events" className="min-w-0 truncate py-3 text-small font-bold uppercase tracking-caps text-text-accent">
            {venue.data.name}
          </Link>
        ) : null}
        <nav aria-label="เมนูหน้าร้าน" className="ml-auto hidden shrink-0 gap-5 md:flex">
          {items.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className={cn("py-3 text-small font-semibold", item.current ? "text-text-accent" : "text-text-muted")}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <Button isIconOnly variant="ghost" aria-label="เปิดเมนู" className="ml-auto size-11 md:hidden" onPress={() => setMenuOpen(true)}>
          <Menu aria-hidden className="size-5" />
        </Button>
      </div>
      {menuOpen ? <PublicNavSheet items={items} onClose={() => setMenuOpen(false)} /> : null}
    </header>
  );
}
