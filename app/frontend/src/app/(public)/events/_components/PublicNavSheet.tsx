"use client";

import { Button, Drawer } from "@heroui/react";
import { X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import type { PublicNavItem } from "../_lib/public-nav";

/** The phone menu: the header's links as a bottom sheet, mounted only while open. */
export function PublicNavSheet({ items, onClose }: Readonly<{ items: PublicNavItem[]; onClose: () => void }>) {
  return (
    <Drawer.Backdrop isOpen onOpenChange={(open) => (open ? undefined : onClose())}>
      <Drawer.Content placement="bottom">
        <Drawer.Dialog>
          <Drawer.Header className="flex flex-row items-center justify-between gap-2">
            <Drawer.Heading>เมนู</Drawer.Heading>
            <Button isIconOnly className="size-11" variant="ghost" aria-label="ปิด" onPress={onClose}>
              <X aria-hidden size={20} />
            </Button>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col">
            {items.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={onClose}
                aria-current={item.current ? "page" : undefined}
                className={cn("flex min-h-11 items-center text-body-md", item.current ? "text-text-accent" : "text-text-muted")}
              >
                {item.label}
              </Link>
            ))}
          </Drawer.Body>
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  );
}
