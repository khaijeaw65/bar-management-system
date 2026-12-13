import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { RequestScope } from "../../_lib/request-form";

const COPY: Record<RequestScope, { title: string; lead: string }> = {
  seats: { title: "ขอจองโต๊ะ", lead: "จองได้ทุกวันที่ร้านเปิด · ร้านยืนยันและจัดโต๊ะให้ทางโทรศัพท์ / LINE" },
  whole_bar: { title: "ขอจองเหมาทั้งร้าน", lead: "เลือกวันที่ยังว่าง · เจ้าของจะติดต่อกลับเพื่อคุยค่าเหมาร้านและมัดจำ" },
};

/** The form pages' frame (board `PF`): back to the venue page, title, lead. */
export function RequestPage({ scope }: Readonly<{ scope: RequestScope }>) {
  const copy = COPY[scope];
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Link href="/events" className="flex min-h-11 w-fit items-center gap-1 text-small text-text-accent">
        <ChevronLeft aria-hidden className="size-4" />
        กลับหน้าร้าน
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-title text-text-body">{copy.title}</h1>
        <p className="text-body text-text-muted">{copy.lead}</p>
      </header>
    </div>
  );
}
