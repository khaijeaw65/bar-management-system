"use client";

import type { CreateReorderPos, ReorderItem, ReorderPosResult } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { isPermissionDenied } from "@/lib/api/errors";
import { createReorderPos, getReorder, setDefaultSupplier } from "@/lib/api/purchasing";
import { generateUuid } from "@/lib/utils/uuid";
import type { PickerOption } from "../../_components/Picker";
import { usePurchasingWrite } from "../../_hooks/usePurchasingWrite";
import { useSuppliers } from "../../_hooks/useSuppliers";
import { trimQty } from "../../_lib/money";
import {
  buildReorderRequest,
  countSelectedGroups,
  groupReorderItems,
  reorderBodyKey,
  reorderGroupTotal,
} from "../../_lib/reorder";

interface PendingKey {
  fingerprint: string;
  key: string;
}

/** P-8..P-10: loads reorder + suppliers, manages checked/qty/errors, idempotent create, and default-supplier assign. */
export function useReorder() {
  const router = useRouter();
  const write = usePurchasingWrite();
  const reorderQuery = useQuery({ queryKey: ["purchasing", "reorder"], queryFn: getReorder, retry: false });
  const suppliersQuery = useSuppliers();

  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [checkedOverrides, setCheckedOverrides] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const pendingKeyRef = useRef<PendingKey | null>(null);

  const items = reorderQuery.data?.items;
  const suppliers = suppliersQuery.data;

  const groups = useMemo(
    () => (items && suppliers ? groupReorderItems(items, suppliers) : []),
    [items, suppliers],
  );

  const supplierOptions: PickerOption[] = useMemo(
    () => (suppliers ?? []).filter((entry) => entry.isActive).map((entry) => ({ id: entry.id, label: entry.name })),
    [suppliers],
  );

  const checkedMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const group of groups) {
      for (const row of group.rows) {
        map[row.inventoryItemId] = group.isUnassigned ? false : (checkedOverrides[row.inventoryItemId] ?? true);
      }
    }
    return map;
  }, [groups, checkedOverrides]);

  const effectiveQtys = useMemo(() => {
    const map: Record<string, string> = {};
    for (const group of groups) {
      for (const row of group.rows) {
        map[row.inventoryItemId] = qtys[row.inventoryItemId] ?? trimQty(row.suggestedQty);
      }
    }
    return map;
  }, [groups, qtys]);

  const announceResult = (result: ReorderPosResult) => {
    if (result.orders.length > 0) {
      const summary = result.orders.map((po) => `${po.poNo} ${po.supplierName}`).join(" · ");
      const toastId = toast.success(`สร้างร่างใบสั่งซื้อ ${result.orders.length} ใบ`, {
        description: `${summary} — ตรวจแล้วกด ส่ง`,
        actionProps: {
          children: "ดูใบสั่งซื้อ",
          onPress: () => {
            toast.close(toastId);
            router.push("/pos/stock/purchasing/orders");
          },
        },
      });
    }
    if (result.alreadyOrdered.length > 0) {
      toast.warning(`${result.alreadyOrdered.length} รายการมีในใบสั่งซื้อที่เปิดอยู่แล้ว`);
    }
    if (result.unassigned.length > 0) {
      toast.warning(`${result.unassigned.length} รายการยังไม่มีผู้ขายประจำ — ตั้งผู้ขายก่อน`);
    }
  };

  const createMutation = useMutation({
    mutationFn: ({ body, key }: { body: CreateReorderPos; key: string }) => createReorderPos(body, key),
    onSuccess: async (result) => {
      pendingKeyRef.current = null;
      setErrors({});
      announceResult(result);
      await write.refresh();
    },
    onError: (error) => {
      if (!isPermissionDenied(error)) toast.danger("สร้างใบสั่งซื้อไม่สำเร็จ ลองอีกครั้ง");
    },
  });

  const assignMutation = useMutation({
    mutationFn: ({ itemId, supplierId }: { itemId: string; supplierId: string }) =>
      setDefaultSupplier(itemId, { supplierId }),
    onSuccess: async (result) => {
      setCheckedOverrides((prev) => ({ ...prev, [result.inventoryItemId]: true }));
      await write.refresh();
    },
    onError: (error) => {
      if (!isPermissionDenied(error)) toast.danger("ตั้งผู้ขายประจำไม่สำเร็จ");
    },
  });

  const setQty = (itemId: string, value: string) => {
    setQtys((prev) => ({ ...prev, [itemId]: value }));
    setErrors((prev) => {
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const toggle = (itemId: string, on: boolean) => {
    setCheckedOverrides((prev) => ({ ...prev, [itemId]: on }));
    setErrors((prev) => {
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const submit = () => {
    const built = buildReorderRequest(groups, effectiveQtys, checkedMap);
    if (Object.keys(built.errors).length > 0) {
      setErrors(built.errors);
      return;
    }
    if (built.lines.length === 0) return;
    setErrors({});
    const fingerprint = reorderBodyKey(built.lines);
    const key =
      pendingKeyRef.current?.fingerprint === fingerprint ? pendingKeyRef.current.key : generateUuid();
    pendingKeyRef.current = { fingerprint, key };
    createMutation.mutate({ body: { lines: built.lines }, key });
  };

  const selectedGroupCount = countSelectedGroups(groups, checkedMap);
  const isPending = reorderQuery.isPending || suppliersQuery.isPending;
  const isError = reorderQuery.isError || suppliersQuery.isError;

  return {
    isPending,
    isError,
    isEmpty: !isPending && !isError && groups.length === 0,
    groups,
    supplierOptions,
    selectedGroupCount,
    submitting: createMutation.isPending,
    assigning: assignMutation.isPending,
    retry: () => {
      void reorderQuery.refetch();
      void suppliersQuery.refetch();
    },
    isChecked: (item: ReorderItem) => Boolean(checkedMap[item.inventoryItemId]),
    qtyOf: (item: ReorderItem) => effectiveQtys[item.inventoryItemId] ?? trimQty(item.suggestedQty),
    errorOf: (itemId: string) => errors[itemId] ?? null,
    groupTotal: (groupIndex: number) => {
      const group = groups[groupIndex];
      return group ? reorderGroupTotal(group, effectiveQtys, checkedMap) : "≈ —";
    },
    setQty,
    toggle,
    submit,
    assignSupplier: (itemId: string, supplierId: string) => assignMutation.mutate({ itemId, supplierId }),
  };
}

export type ReorderState = ReturnType<typeof useReorder>;
