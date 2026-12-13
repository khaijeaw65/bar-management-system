import { Alert } from "@heroui/react";
import type { Notice } from "@/lib/reservations/confirm";

// P-3 / P-6: how many fields are still in error (each message sits under its field), else why the server refused.
export function RequestAlert({ errorCount, notice }: Readonly<{ errorCount: number; notice: Notice | null }>) {
  const shown: Notice | null = errorCount > 0 ? { tone: "danger", title: `ยังยืนยันไม่ได้ — แก้ ${errorCount} จุด`, body: null } : notice;
  if (!shown) return null;
  return (
    <Alert status={shown.tone} role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{shown.title}</Alert.Title>
        {shown.body ? <Alert.Description>{shown.body}</Alert.Description> : null}
      </Alert.Content>
    </Alert>
  );
}
