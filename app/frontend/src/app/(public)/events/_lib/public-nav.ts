import type { Route } from "next";

// P-2: the public header's five links (board `pubNav`). On the home the section links are in-page hashes.

export interface PublicNavItem {
  label: string;
  href: Route;
  /** The page being shown; the home counts as อีเวนต์. Any other path marks nothing. */
  current: boolean;
}

export function publicNavItems(pathname: string): PublicNavItem[] {
  const home = pathname === "/events";
  return [
    { label: "อีเวนต์", href: home ? "#events" : "/events#events", current: home },
    { label: "เกี่ยวกับร้าน", href: home ? "#about" : "/events#about", current: false },
    { label: "จองโต๊ะ", href: "/events/book/table", current: pathname === "/events/book/table" },
    { label: "เหมาร้าน", href: "/events/book/whole-bar", current: pathname === "/events/book/whole-bar" },
    { label: "ติดต่อ", href: home ? "#contact" : "/events#contact", current: false },
  ];
}
