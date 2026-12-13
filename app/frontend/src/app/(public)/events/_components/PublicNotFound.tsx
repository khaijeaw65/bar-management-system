import { buttonVariants } from "@heroui/react";
import Link from "next/link";

// P-7: a public link that leads nowhere — unknown ticket token, unknown event, or one not on sale (ui.md PG3).
export function PublicNotFound() {
  return (
    <section className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-title text-text-body">ไม่พบหน้านี้</h1>
      <p className="text-body text-text-muted">ลิงก์อาจไม่ถูกต้องหรืออีเวนต์นี้ไม่ได้เปิดขายแล้ว</p>
      <Link href="/events" className={buttonVariants({ variant: "primary" })}>
        ดูอีเวนต์ทั้งหมด
      </Link>
    </section>
  );
}
