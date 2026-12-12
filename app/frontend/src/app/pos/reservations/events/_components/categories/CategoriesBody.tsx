"use client";

import { Skeleton } from "@heroui/react";
import { LoadError } from "@/components/ui/LoadError";
import { useCategoryActions } from "../../_hooks/useCategoryActions";
import { useEventCategories } from "../../_hooks/useEventCategories";
import { useEvents } from "../../_hooks/useEvents";
import { AddCategory } from "./AddCategory";
import { CategoryList } from "./CategoryList";

export function CategoriesBody() {
  const categories = useEventCategories();
  const events = useEvents();
  const actions = useCategoryActions();
  if (categories.isPending || events.isPending) {
    return <Skeleton aria-busy="true" aria-label="กำลังโหลดหมวด" className="h-40 w-full rounded-card" />;
  }
  if (categories.isError || events.isError) {
    return <LoadError onRetry={() => void Promise.all([categories.refetch(), events.refetch()])} />;
  }

  return (
    <>
      <p className="text-small text-text-muted">
        หมวดเป็นป้ายบนหน้าเว็บเท่านั้น · ตั๋วและงานส่วนตัวขึ้นกับชนิดอีเวนต์ (ขายตั๋ว · เปิดปกติ · ส่วนตัว) ซึ่งแก้ไม่ได้
      </p>
      <CategoryList categories={categories.data} events={events.data} actions={actions} />
      <AddCategory onAdd={actions.create} />
      <p className="text-small text-text-muted">ลากเพื่อเรียง · ปิดใช้แล้ว อีเวนต์เดิมยังแสดงหมวดเดิม แต่เลือกให้อีเวนต์ใหม่ไม่ได้</p>
    </>
  );
}
