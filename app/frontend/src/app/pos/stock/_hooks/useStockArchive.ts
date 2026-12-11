"use client";

import type { InventoryItem } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { archiveInventoryItem } from "@/lib/api/inventory";
import { isPermissionDenied } from "@/lib/api/errors";

export function useStockArchive(item: InventoryItem | undefined) {
  const client = useQueryClient();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);

  const mutation = useMutation({
    mutationFn: (id: string) => archiveInventoryItem(id),
    onSuccess: (archived) => {
      void client.invalidateQueries({ queryKey: ["inventory"] });
      toast.success("ปิดใช้งานแล้ว", { description: archived.name });
      router.push("/pos/stock");
    },
    onError: (error) => {
      if (!isPermissionDenied(error)) toast.danger("ปิดใช้งานไม่สำเร็จ ลองอีกครั้ง");
    },
  });

  return {
    confirming,
    pending: mutation.isPending,
    ask: () => setConfirming(true),
    cancel: () => setConfirming(false),
    confirm: () => {
      if (item && !mutation.isPending) mutation.mutate(item.id);
    },
  };
}
