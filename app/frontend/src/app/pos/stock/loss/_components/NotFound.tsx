"use client";

import { Button } from "@heroui/react";
import { useRouter } from "next/navigation";
import { lossListHref } from "../_lib/loss-period";

// P-5: an id the server does not know (404).
export function NotFound({ search }: Readonly<{ search: string }>) {
  const router = useRouter();
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-12 text-center">
      <h1 className="text-title">ไม่พบรายการนี้</h1>
      <Button variant="secondary" onPress={() => router.push(lossListHref(search))}>
        กลับไปของหาย
      </Button>
    </div>
  );
}
