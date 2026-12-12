import { Alert, Button, Skeleton } from "@heroui/react";

// The loss skeleton and error (BRIEF-106), shared by every นับสต็อก / ของหาย sub-tab (BRIEF-108 P-4, P-6, P-9).
export function StockSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <div aria-busy="true" aria-label={label} className="flex flex-col gap-3">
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

export function StockError({ title, onRetry }: Readonly<{ title: string; onRetry: () => void }>) {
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
