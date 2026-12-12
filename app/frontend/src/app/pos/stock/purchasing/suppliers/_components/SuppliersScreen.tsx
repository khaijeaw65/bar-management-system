"use client";

import type { Supplier } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { ListEmpty, ListError, ListSkeleton } from "../../_components/ListStates";
import { PurchasingNav } from "../../_components/PurchasingNav";
import { SupplierDrawer } from "../../_components/SupplierDrawer";
import { useSuppliers } from "../../_hooks/useSuppliers";
import { SuppliersTable } from "./SuppliersTable";

type Editing = { supplier: Supplier | null } | null;

// suppliers·1 (Screen.dc.html:288-310): the list, เพิ่มผู้ขาย, a row or its icon opens the drawer (P-3).
export function SuppliersScreen() {
  const list = useSuppliers();
  const [editing, setEditing] = useState<Editing>(null);
  const add = (
    <Button size="sm" onPress={() => setEditing({ supplier: null })}>
      <Plus aria-hidden size={16} />
      เพิ่มผู้ขาย
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      <PurchasingNav current="suppliers" />
      <h1 className="sr-only">ผู้ขาย</h1>
      <div className="flex justify-end">{add}</div>
      {list.isPending ? <ListSkeleton label="กำลังโหลดผู้ขาย" /> : null}
      {list.isError ? <ListError title="โหลดรายชื่อผู้ขายไม่สำเร็จ" onRetry={() => void list.refetch()} /> : null}
      {list.data?.length === 0 ? (
        <ListEmpty title="ยังไม่มีผู้ขาย" hint="เพิ่มผู้ขายพร้อมเครดิตวัน เพื่อใช้ในใบสั่งซื้อและซื้อหน้าร้าน">
          {add}
        </ListEmpty>
      ) : null}
      {list.data && list.data.length > 0 ? <SuppliersTable rows={list.data} onOpen={(supplier) => setEditing({ supplier })} /> : null}
      {editing ? <SupplierDrawer supplier={editing.supplier} creditDays={30} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
