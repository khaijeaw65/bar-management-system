"use client";

import { Alert, Button } from "@heroui/react";

export function StockListError({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <Alert status="danger" role="alert">
      <Alert.Content>
        <Alert.Title>โหลดรายการสต็อกไม่สำเร็จ</Alert.Title>
        <Alert.Description>ตรวจการเชื่อมต่อแล้วลองอีกครั้ง — ยอดในระบบไม่หาย</Alert.Description>
      </Alert.Content>
      <Button size="sm" variant="secondary" onPress={onRetry}>
        ลองอีกครั้ง
      </Button>
    </Alert>
  );
}
