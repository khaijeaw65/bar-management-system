import { Alert, Button, Skeleton } from "@heroui/react";
import type { ReactNode } from "react";

/** The shared loading rows (board `DataTable loading`). */
export function ListSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <div aria-busy="true" aria-label={label} className="flex flex-col gap-2">
      {[0, 1, 2, 3, 4].map((key) => (
        <Skeleton key={key} className="h-12 w-full rounded-lg" />
      ))}
    </div>
  );
}

export function ListError({ title, onRetry }: Readonly<{ title: string; onRetry: () => void }>) {
  return (
    <Alert status="danger" role="alert">
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        <Alert.Description>ตรวจการเชื่อมต่อแล้วลองอีกครั้ง</Alert.Description>
      </Alert.Content>
      <Button size="sm" variant="secondary" onPress={onRetry}>
        ลองอีกครั้ง
      </Button>
    </Alert>
  );
}

/** The board's empty card (receipts·4): a title, a hint, and the screen's own first action. */
export function ListEmpty({ title, hint, children }: Readonly<{ title: string; hint: string; children: ReactNode }>) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card bg-surface-card px-6 py-12 text-center">
      <p className="text-subhead">{title}</p>
      <p className="max-w-120 text-small text-text-muted">{hint}</p>
      <div className="mt-2">{children}</div>
    </div>
  );
}
