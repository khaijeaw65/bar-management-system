"use client";

import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { EventsBoard } from "./_components/EventsBoard";

export default function EventsPage() {
  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-title">อีเวนต์</h1>
        <Button>
          <Plus aria-hidden size={16} />
          สร้างอีเวนต์
        </Button>
      </div>
      <EventsBoard onCreate={() => undefined} onEdit={() => undefined} />
    </>
  );
}
