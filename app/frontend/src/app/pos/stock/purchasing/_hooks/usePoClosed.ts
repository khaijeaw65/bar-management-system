"use client";

import { toast } from "@heroui/react";
import { useRouter } from "next/navigation";
import { usePurchasingWrite } from "./usePurchasingWrite";

/** PG1: a PO closed meanwhile (PO_NOT_OPEN) — Toast, refetch the PO queries, back to the PO list. */
export function usePoClosed() {
  const router = useRouter();
  const write = usePurchasingWrite();
  return () => {
    toast.danger("ใบสั่งซื้อนี้ปิดแล้ว");
    void write.refresh();
    router.push("/pos/stock/purchasing/orders");
  };
}
