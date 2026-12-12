"use client";

import type { Event } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { CategoriesDialog } from "./_components/categories/CategoriesDialog";
import { EventEditor } from "./_components/editor/EventEditor";
import { EventsBoard } from "./_components/EventsBoard";

export default function EventsPage() {
  /** The open editor: a new event (null) or the one being edited. */
  const [editing, setEditing] = useState<{ event: Event | null } | null>(null);
  const [managing, setManaging] = useState(false);
  const create = () => setEditing({ event: null });
  const manage = () => setManaging(true);

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-title">อีเวนต์</h1>
        <Button onPress={create}>
          <Plus aria-hidden size={16} />
          สร้างอีเวนต์
        </Button>
      </div>
      <EventsBoard onCreate={create} onEdit={(event) => setEditing({ event })} onManageCategories={manage} />
      {editing ? <EventEditor event={editing.event} onClose={() => setEditing(null)} onManageCategories={manage} /> : null}
      {managing ? <CategoriesDialog onClose={() => setManaging(false)} /> : null}
    </>
  );
}
