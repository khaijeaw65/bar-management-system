import { Breadcrumbs, Chip } from "@heroui/react";
import Link from "next/link";

export function EditorHeading({ title, crumb, dirty }: Readonly<{ title: string; crumb: string; dirty: boolean }>) {
  return (
    <>
      <Breadcrumbs>
        <Breadcrumbs.Item>
          <Link href="/pos/menu">เมนู</Link>
        </Breadcrumbs.Item>
        <Breadcrumbs.Item>{crumb}</Breadcrumbs.Item>
      </Breadcrumbs>
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">{title}</h1>
        {dirty ? <Chip size="sm">ยังไม่บันทึก</Chip> : null}
      </div>
    </>
  );
}
