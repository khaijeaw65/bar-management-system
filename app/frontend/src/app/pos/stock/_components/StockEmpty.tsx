"use client";

import { Button } from "@heroui/react";
import { useRouter } from "next/navigation";

export function StockEmpty({ noItems }: Readonly<{ noItems: boolean }>) {
  const router = useRouter();

  if (!noItems) {
    return (
      <div className="flex flex-col gap-1 py-8 text-center">
        <p className="text-text-body">ไม่พบรายการที่ค้นหา</p>
        <p className="text-small text-text-muted">ลองคำอื่น หรือเลือกตัวกรอง ทั้งหมด</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <p className="text-text-body">ยังไม่มีรายการสต็อก</p>
      <p className="text-small text-text-muted">
        เริ่มจากของแพงหรือหายบ่อย เช่น เหล้า เบียร์สด แล้วผูกกับเมนูที่ เมนู › ตัดสต็อก
      </p>
      <Button onPress={() => router.push("/pos/stock/new")}>เพิ่มรายการแรก</Button>
    </div>
  );
}
