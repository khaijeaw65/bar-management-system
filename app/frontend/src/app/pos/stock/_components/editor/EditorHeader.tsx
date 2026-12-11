"use client";

import { Breadcrumbs, Button, Chip } from "@heroui/react";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";

export function EditorHeader({ title, dirty, onBack }: Readonly<{ title: string; dirty: boolean; onBack: () => void }>) {
  return (
    <div className="flex items-center gap-3">
      <Button isIconOnly variant="ghost" aria-label="กลับไปรายการสต็อก" onPress={onBack}>
        <ChevronLeft size={20} aria-hidden />
      </Button>
      <div className="flex min-w-0 flex-col">
        <Breadcrumbs>
          <Breadcrumbs.Item>
            <Link href="/pos/stock">สต็อก</Link>
          </Breadcrumbs.Item>
          <Breadcrumbs.Item>{title}</Breadcrumbs.Item>
        </Breadcrumbs>
        <h1 className="truncate text-title">{title}</h1>
      </div>
      {dirty ? <Chip size="sm">ยังไม่บันทึก</Chip> : null}
    </div>
  );
}
