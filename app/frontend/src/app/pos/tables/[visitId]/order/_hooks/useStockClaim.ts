"use client";

import { toast } from "@heroui/react";
import type { MenuItem } from "@bar/contracts";
import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { createStockOverride } from "@/lib/api/inventory";
import type { CartAction } from "@/lib/order/cart";
import { CLAIM_QTY_ERROR, distinctBlockers, parseClaimQty, stepClaimQty } from "@/lib/stock/claim";

export type ClaimSource = "tile" | "sheet" | "void";
export type ClaimAlertKind = "second" | "forbidden" | null;

interface ClaimTarget {
  itemId: string;
  source: ClaimSource;
  trigger: HTMLElement | null;
  snapshot: MenuItem;
}

interface UseStockClaimOptions {
  items: readonly MenuItem[] | undefined;
  disconnected: boolean;
  refetchItems: () => Promise<{ items: MenuItem[] } | undefined>;
  dispatch: (action: CartAction) => void;
}

function focusAfterSuccess(source: ClaimSource, itemId: string): void {
  requestAnimationFrame(() => {
    if (source === "tile") {
      document.querySelector<HTMLElement>(`[data-menu-tile="${itemId}"]`)?.focus();
      return;
    }
    if (source === "sheet") {
      document.querySelector<HTMLElement>('[data-item-sheet-variants] input[type="radio"]:not(:disabled)')?.focus();
      return;
    }
    document.querySelector<HTMLElement>("[data-pos-send]")?.focus();
  });
}

export function useStockClaim({ items, disconnected, refetchItems, dispatch }: UseStockClaimOptions) {
  const [target, setTarget] = useState<ClaimTarget | null>(null);
  const [qty, setQty] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [alert, setAlert] = useState<ClaimAlertKind>(null);

  const liveItem = target ? (items?.find((entry) => entry.id === target.itemId) ?? target.snapshot) : null;
  const liveBlockers = liveItem ? distinctBlockers(liveItem) : [];
  // G2 R11: if a live refetch clears blockers while the modal is open, keep snapshot blockers until submit resolves (R8).
  const blockers = target ? (liveBlockers.length > 0 ? liveBlockers : distinctBlockers(target.snapshot)) : [];
  const isMulti = alert === "second" || blockers.length > 1;

  const mutation = useMutation({
    mutationFn: (input: { menuItemId: string; claimedQty?: string }) => createStockOverride(input),
  });

  const open = useCallback((item: MenuItem, source: ClaimSource) => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setTarget({ itemId: item.id, source, trigger, snapshot: item });
    setQty("");
    setFieldError(null);
    setAlert(null);
  }, []);

  const close = useCallback(() => {
    if (mutation.isPending) return;
    const trigger = target?.trigger ?? null;
    setTarget(null);
    setFieldError(null);
    setAlert(null);
    if (trigger) requestAnimationFrame(() => trigger.focus());
  }, [mutation.isPending, target]);

  const changeQty = useCallback((value: string) => {
    setQty(value);
    setFieldError(null);
  }, []);

  const stepQty = useCallback((delta: 1 | -1) => {
    setQty((current) => stepClaimQty(current, delta));
    setFieldError(null);
  }, []);

  const submit = useCallback(async () => {
    if (!target || !liveItem || mutation.isPending || disconnected || alert === "forbidden") return;
    let body: { menuItemId: string; claimedQty?: string } = { menuItemId: liveItem.id };
    if (!isMulti && blockers.length === 1 && blockers[0]) {
      const parsed = parseClaimQty(qty, blockers[0]);
      if (!parsed.ok) {
        setFieldError(parsed.error);
        return;
      }
      if (parsed.claimedQty !== undefined) {
        body = { menuItemId: liveItem.id, claimedQty: parsed.claimedQty };
      }
    }
    setFieldError(null);
    try {
      const response = await mutation.mutateAsync(body);
      const refetched = await refetchItems();
      const freshItems = refetched?.items ?? items ?? [];
      const fresh = freshItems.find((entry) => entry.id === liveItem.id);
      dispatch({ type: "revive", items: freshItems });
      const source = target.source;
      setTarget(null);
      if (fresh?.availableNow && response.overrides.length > 0) {
        toast.success(`เปิดขาย ${liveItem.name} แล้ว`, {
          description: "ระบบจะตรวจตอนเปิดของใหม่หรือนับสต็อกครั้งถัดไป",
        });
      } else if (fresh?.availableNow) {
        toast.info(`${liveItem.name} ขายได้แล้ว`, {
          description: "มีของเข้าระบบระหว่างนั้น — ไม่ต้องทำอะไรเพิ่ม",
        });
      } else {
        toast.info(`${liveItem.name} ถูกปิดขายแล้ว`, {
          description: "เมนูนี้ถูกปิดขายระหว่างนั้น — เลือกเมนูอื่น",
        });
      }
      focusAfterSuccess(source, liveItem.id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        const refetched = await refetchItems();
        const fresh = refetched?.items.find((entry) => entry.id === liveItem.id);
        if (fresh && distinctBlockers(fresh).length > 1) {
          setAlert("second");
          setQty("");
          setFieldError(null);
          return;
        }
        setFieldError(error.message || CLAIM_QTY_ERROR);
        return;
      }
      if (error instanceof ApiError && error.status === 403) {
        setAlert("forbidden");
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        setTarget(null);
        toast.danger("ไม่พบเมนูนี้แล้ว");
        void refetchItems();
        return;
      }
      toast.danger("เปิดขายไม่สำเร็จ — กดอีกครั้ง", { description: "จำนวนที่ใส่ยังอยู่" });
    }
  }, [target, liveItem, mutation, disconnected, alert, isMulti, blockers, qty, refetchItems, items, dispatch]);

  return {
    item: liveItem,
    blockers,
    isMulti,
    qty,
    fieldError,
    alert,
    pending: mutation.isPending,
    open,
    close,
    changeQty,
    stepQty,
    submit,
  };
}
