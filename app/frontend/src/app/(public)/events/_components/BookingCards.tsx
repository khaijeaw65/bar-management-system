import { buttonVariants } from "@heroui/react";
import type { Route } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

const HEADING_ID = "public-booking-heading";

export function BookingCards({ horizonMonths }: Readonly<{ horizonMonths: number }>) {
  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-3">
      <h2 id={HEADING_ID} className="text-title text-text-body">
        จองโต๊ะ / เหมาร้าน
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        <BookingCard
          title="ขอจองโต๊ะ"
          sub="ทุกวันที่ร้านเปิด"
          text="ร้านยืนยันและจัดโต๊ะทางโทร / LINE · ไม่ต้องจ่ายเงินบนหน้าเว็บ"
          href="/events/book/table"
          action="ขอจองโต๊ะ"
        />
        <BookingCard
          title="ขอเหมาร้าน"
          sub="งานเลี้ยง · วันเกิด"
          text={`ดูวันว่างล่วงหน้าได้ถึง ${horizonMonths} เดือน · เจ้าของติดต่อกลับเรื่องค่าเหมาร้านและมัดจำ`}
          href="/events/book/whole-bar"
          action="ดูวันว่าง"
        />
      </div>
    </section>
  );
}

interface BookingCardProps {
  title: string;
  sub: string;
  text: string;
  href: Route;
  action: string;
}

function BookingCard({ title, sub, text, href, action }: Readonly<BookingCardProps>) {
  return (
    <div className="flex flex-col gap-2 rounded-card border border-line-hairline bg-surface-card p-4">
      <h3 className="text-subhead text-text-body">{title}</h3>
      <p className="text-small text-text-accent">{sub}</p>
      <p className="text-body text-text-muted">{text}</p>
      <Link href={href} className={cn(buttonVariants({ variant: "secondary" }), "mt-auto min-h-11 w-fit")}>
        {action}
      </Link>
    </div>
  );
}
