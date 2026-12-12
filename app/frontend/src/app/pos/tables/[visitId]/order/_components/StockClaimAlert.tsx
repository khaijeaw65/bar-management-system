"use client";

import { Alert } from "@heroui/react";
import type { ClaimAlertKind } from "../_hooks/useStockClaim";

const COPY = {
  second: {
    status: "warning" as const,
    title: "มีวัตถุดิบหมดเพิ่ม",
    body: "เปิดขายต่อได้โดยไม่ระบุจำนวน",
  },
  forbidden: {
    status: "danger" as const,
    title: "ต้องใช้สิทธิ์ เปิด/ปิดขายเมนู",
    body: "(menu:toggle_availability) · ให้ผู้จัดการเปิดขาย หรือเพิ่มสิทธิ์ให้บัญชีนี้",
  },
  offline: {
    status: "warning" as const,
    title: "การเชื่อมต่อขาด",
    body: "กดเปิดขายต่อได้เมื่อสัญญาณกลับมา — ระบบไม่เก็บคำสั่งไว้ส่งทีหลัง",
  },
} as const;

interface StockClaimAlertProps {
  alert: ClaimAlertKind;
  disconnected: boolean;
}

export function StockClaimAlert({ alert, disconnected }: Readonly<StockClaimAlertProps>) {
  const key = disconnected ? "offline" : alert;
  if (!key) return null;
  const entry = COPY[key];

  return (
    <Alert status={entry.status} role="alert">
      <Alert.Content>
        <Alert.Title>{entry.title}</Alert.Title>
        <Alert.Description>{entry.body}</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}
