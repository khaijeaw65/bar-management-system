"use client";

import type { PublicVenue } from "@bar/contracts";
import { Skeleton } from "@heroui/react";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import type { TurnstileHandle } from "@/components/turnstile/TurnstileWidget";
import { LoadError } from "@/components/ui/LoadError";
import { usePublicVenue } from "../../_hooks/usePublicSite";
import { useRequestForm } from "../../_hooks/useRequestForm";
import type { RequestScope } from "../../_lib/request-form";
import { RequestForm } from "./RequestForm";
import { RequestSent } from "./RequestSent";

const COPY: Record<RequestScope, { title: string; lead: string }> = {
  seats: { title: "ขอจองโต๊ะ", lead: "จองได้ทุกวันที่ร้านเปิด · ร้านยืนยันและจัดโต๊ะให้ทางโทรศัพท์ / LINE" },
  whole_bar: { title: "ขอจองเหมาทั้งร้าน", lead: "เลือกวันที่ยังว่าง · เจ้าของจะติดต่อกลับเพื่อคุยค่าเหมาร้านและมัดจำ" },
};

/** The form pages (board `PF`): the venue gives the booking horizon, LINE and the privacy notice. */
export function RequestPage({ scope }: Readonly<{ scope: RequestScope }>) {
  const venue = usePublicVenue();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {venue.isError ? <LoadError onRetry={() => void venue.refetch()} /> : null}
      {venue.isPending ? <Skeleton aria-label="กำลังโหลดแบบฟอร์ม" className="h-96 w-full rounded-card" /> : null}
      {venue.data ? <RequestFlow scope={scope} venue={venue.data} /> : null}
    </div>
  );
}

function RequestFlow({ scope, venue }: Readonly<{ scope: RequestScope; venue: PublicVenue }>) {
  const widget = useRef<TurnstileHandle>(null);
  const form = useRequestForm(scope, venue, widget);
  if (form.sent !== null) return <RequestSent scope={scope} summary={form.sent} />;
  const copy = COPY[scope];
  return (
    <>
      <Link href="/events" className="flex min-h-11 w-fit items-center gap-1 text-small text-text-accent">
        <ChevronLeft aria-hidden className="size-4" />
        กลับหน้าร้าน
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-title text-text-body">{copy.title}</h1>
        <p className="text-body text-text-muted">{copy.lead}</p>
      </header>
      <RequestForm scope={scope} form={form} venue={venue} widget={widget} />
    </>
  );
}
