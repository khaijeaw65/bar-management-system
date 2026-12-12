"use client";

import type { Event } from "@bar/contracts";
import { Button, Skeleton } from "@heroui/react";
import { Tags } from "lucide-react";
import { useState } from "react";
import { LoadError } from "@/components/ui/LoadError";
import { useIsPhone } from "../../../stock/_hooks/useIsPhone";
import { useEvents } from "../_hooks/useEvents";
import { useNow } from "../_hooks/useNow";
import { filterEvents, type EventFilter } from "../_lib/filter";
import { EventCards } from "./EventCards";
import { EventChips } from "./EventChips";
import { EventsEmpty } from "./EventsEmpty";
import { EventsTable } from "./EventsTable";

function Loading() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดอีเวนต์" className="flex flex-col gap-2">
      {[0, 1, 2, 3, 4].map((key) => (
        <Skeleton key={key} className="h-12 w-full rounded-lg" />
      ))}
    </div>
  );
}

interface EventsBoardProps {
  onCreate: () => void;
  onEdit: (event: Event) => void;
  onManageCategories: () => void;
}

// cms·1, ·2, ·16, ·19: chips over the rows, or a state.
export function EventsBoard({ onCreate, onEdit, onManageCategories }: Readonly<EventsBoardProps>) {
  const list = useEvents();
  const phone = useIsPhone();
  const now = useNow();
  const [filter, setFilter] = useState<EventFilter>("upcoming");
  if (list.isPending) return <Loading />;
  if (list.isError) return <LoadError title="โหลดอีเวนต์ไม่สำเร็จ" onRetry={() => void list.refetch()} />;

  const rows = filterEvents(list.data, filter, now);
  const Rows = phone ? EventCards : EventsTable;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <EventChips events={list.data} now={now} filter={filter} onChoose={setFilter} />
        <div className="flex-1" />
        <Button variant="secondary" size="sm" onPress={onManageCategories}>
          <Tags aria-hidden size={16} />
          จัดการหมวดอีเวนต์
        </Button>
      </div>
      {list.data.length === 0 ? <EventsEmpty onCreate={onCreate} /> : null}
      {list.data.length > 0 && rows.length === 0 ? <p className="py-8 text-center text-text-muted">ไม่มีอีเวนต์ในตัวกรองนี้</p> : null}
      {rows.length > 0 ? <Rows events={rows} now={now} onEdit={onEdit} /> : null}
    </>
  );
}
