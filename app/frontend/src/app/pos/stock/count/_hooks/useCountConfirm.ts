"use client";

import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { confirmCount } from "@/lib/api/inventory";
import { ApiError } from "@/lib/api/errors";
import { formatSignedBaht } from "@/lib/stock/signed";
import { CURRENT_COUNT_KEY } from "./useCountData";

// P-8: confirm once, refresh every stock read it moved, then show the new rows in ประวัติ. A 404 / 409 means the
// count was confirmed or changed elsewhere: read the current count again (a confirmed one reads null → the sheet).
export function useCountConfirm(countId: string) {
  const client = useQueryClient();
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: () => confirmCount(countId),
    onSuccess: async (result) => {
      toast.success("ปรับยอดตามนับแล้ว", {
        description: `${result.applied} รายการ · ${formatSignedBaht(result.totalDifferenceValue)} · นับขาดรวมใน ของหาย`,
      });
      router.push("/pos/stock/history");
      await Promise.all(
        [["inventory", "items"], ["inventory", "loss"], ["inventory", "overrides"], ["inventory", "transactions"], CURRENT_COUNT_KEY].map(
          (queryKey) => client.invalidateQueries({ queryKey }),
        ),
      );
    },
    onError: async (error) => {
      if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
        await client.invalidateQueries({ queryKey: CURRENT_COUNT_KEY });
        return;
      }
      toast.danger("ปรับยอดไม่สำเร็จ", { description: "ยังไม่ได้ปรับยอด — กดอีกครั้ง" });
    },
  });

  return { confirm: () => mutation.mutate(), pending: mutation.isPending };
}
