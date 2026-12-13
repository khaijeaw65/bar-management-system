import { Alert, buttonVariants, Skeleton } from "@heroui/react";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { LoadError } from "@/components/ui/LoadError";
import { cn } from "@/lib/utils/cn";

// AC 11, decided here (§8): the not-found card, the open-shift notice and the loading state.
export function SummaryNotFound() {
  const back = (
    <Link href="/pos/reports/shifts" className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "shrink-0")}>
      กลับไปประวัติกะ
    </Link>
  );
  return <LoadError title="ไม่พบกะ" description="กะนี้อาจถูกลบหรือลิงก์ไม่ถูกต้อง" action={back} />;
}

export function OpenShiftNotice() {
  return (
    <Alert status="accent">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>กะนี้ยังเปิดอยู่</Alert.Title>
        <Alert.Description>สรุปและการตรวจทานมีหลังปิดกะ — ดูยอดสดได้ที่หน้ากะ</Alert.Description>
      </Alert.Content>
      <Link href="/pos/shift" className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "shrink-0")}>
        <ArrowRight aria-hidden size={16} />
        ไปที่หน้ากะ
      </Link>
    </Alert>
  );
}

export function SummarySkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดสรุปกะ" className="flex flex-col gap-3">
      <Skeleton className="h-10 w-1/2 rounded-btn" />
      <Skeleton className="h-28 w-full rounded-card" />
      <Skeleton className="h-40 w-full rounded-card" />
    </div>
  );
}
