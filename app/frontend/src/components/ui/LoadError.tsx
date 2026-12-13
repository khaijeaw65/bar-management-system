"use client";

import { Alert, Button } from "@heroui/react";
import type { ReactNode } from "react";

/** A failed load: retry when a retry can help; `action` for a way out instead (e.g. a link back when nothing is there). */
export function LoadError({
  title = "โหลดข้อมูลไม่สำเร็จ",
  description,
  onRetry,
  action,
}: Readonly<{
  title?: string;
  description?: string;
  onRetry?: () => void;
  action?: ReactNode;
}>) {
  return (
    <Alert status="danger" role="alert">
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        {description ? <Alert.Description>{description}</Alert.Description> : null}
      </Alert.Content>
      {onRetry ? (
        <Button size="sm" variant="danger" onPress={onRetry}>
          ลองอีกครั้ง
        </Button>
      ) : null}
      {action}
    </Alert>
  );
}
