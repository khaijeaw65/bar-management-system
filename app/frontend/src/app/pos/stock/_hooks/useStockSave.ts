"use client";

import type { CreateInventoryItem, StockListItem, UpdateInventoryItem } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createInventoryItem, updateInventoryItem } from "@/lib/api/inventory";
import { ApiError, isPermissionDenied } from "@/lib/api/errors";
import { formatStock } from "@/lib/stock/quantity";
import { generateUuid } from "@/lib/utils/uuid";
import { validateEdit, validateNew, type StockDraft } from "../_lib/draft";

type SaveInput = { kind: "create"; payload: CreateInventoryItem } | { kind: "update"; id: string; payload: UpdateInventoryItem };

function inputOf(item: StockListItem | undefined, base: StockDraft, draft: StockDraft) {
  if (!item) {
    const result = validateNew(draft);
    return result.ok ? { ok: true as const, input: { kind: "create" as const, payload: result.payload } } : result;
  }
  const result = validateEdit(draft, base, item);
  return result.ok ? { ok: true as const, input: { kind: "update" as const, id: item.id, payload: result.payload } } : result;
}

const codeOf = (error: unknown) => (error instanceof ApiError && error.status === 409 ? error.code : null);

/** Create or edit (whole form), with the server's 409s mapped to the screen (ui.md CD-16 Action table, P-14). */
export function useStockSave({
  item,
  base,
  draft,
  onUnitLocked,
}: Readonly<{ item: StockListItem | undefined; base: StockDraft; draft: StockDraft; onUnitLocked: () => void }>) {
  const client = useQueryClient();
  const router = useRouter();
  const [attempted, setAttempted] = useState(false);
  // The name the server refused (409); the error shows while the form still holds that name.
  const [takenName, setTakenName] = useState<string | null>(null);
  const [unitLocked, setUnitLocked] = useState(false);
  // One key per body: a retry of the same form replays, an edited form is a new request (P2 client key).
  const keyed = useRef({ body: "", key: generateUuid() });

  const leave = () => {
    void client.invalidateQueries({ queryKey: ["inventory"] });
    router.push("/pos/stock");
  };

  const mutation = useMutation({
    mutationFn: (input: SaveInput) => {
      if (input.kind === "update") return updateInventoryItem(input.id, input.payload);
      const body = JSON.stringify(input.payload);
      if (keyed.current.body !== body) keyed.current = { body, key: generateUuid() };
      return createInventoryItem(input.payload, keyed.current.key);
    },
    onSuccess: (saved) => {
      toast.success("บันทึกแล้ว", { description: `${saved.name} · คงเหลือ ${formatStock(saved)}` });
      leave();
    },
    onError: (error) => {
      const code = codeOf(error);
      if (code === "INVENTORY_ITEM_NAME_TAKEN") return setTakenName(draft.name.trim());
      if (code === "INVENTORY_UNIT_IN_USE") {
        setUnitLocked(true);
        return onUnitLocked();
      }
      if (code === "INVENTORY_ITEM_ARCHIVED") {
        toast.danger("รายการนี้ถูกปิดใช้งานแล้ว");
        return leave();
      }
      if (!isPermissionDenied(error)) toast.danger(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ");
    },
  });

  const result = inputOf(item, base, draft);

  return {
    errors: {
      ...(attempted && !result.ok ? result.errors : {}),
      ...(takenName !== null && takenName === draft.name.trim() ? { name: "ชื่อนี้มีอยู่แล้ว" } : {}),
    },
    pending: mutation.isPending,
    unitLocked,
    submit: () => {
      setAttempted(true);
      if (result.ok && !mutation.isPending) mutation.mutate(result.input);
    },
  };
}
