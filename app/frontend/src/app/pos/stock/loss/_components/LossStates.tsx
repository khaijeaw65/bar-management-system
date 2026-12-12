import { Alert, Button, Skeleton } from "@heroui/react";

export function LossSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดรายงานของหาย" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-22 rounded-card" />
        ))}
      </div>
      {[0, 1, 2, 3, 4].map((key) => (
        <Skeleton key={key} className="h-12 w-full rounded-lg" />
      ))}
    </div>
  );
}

export function LossError({ title, onRetry }: Readonly<{ title: string; onRetry: () => void }>) {
  return (
    <Alert status="danger" role="alert">
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        <Alert.Description>ตรวจการเชื่อมต่อแล้วลองอีกครั้ง — ข้อมูลในระบบไม่หาย</Alert.Description>
      </Alert.Content>
      <Button size="sm" variant="secondary" onPress={onRetry}>
        ลองอีกครั้ง
      </Button>
    </Alert>
  );
}

export function LossEmpty() {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card bg-surface-card px-6 py-12 text-center">
      <p className="text-subhead">ยังไม่มีการเปิดของใหม่ในช่วงนี้</p>
      <p className="max-w-120 text-small text-text-muted">
        ให้บาร์กด เปิดของใหม่ ที่รายการสต็อกทุกครั้งที่เปิดขวด ถัง หรือแพ็คใหม่ — ระบบจะเทียบกับยอดขายให้เอง
      </p>
    </div>
  );
}
