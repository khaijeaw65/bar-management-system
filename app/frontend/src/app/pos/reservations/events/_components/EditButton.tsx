import type { Event } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Pencil } from "lucide-react";

export function EditButton({ event, onEdit }: Readonly<{ event: Event; onEdit: (event: Event) => void }>) {
  return (
    <Button isIconOnly variant="ghost" className="size-11 shrink-0" aria-label={`แก้ไข ${event.title}`} onPress={() => onEdit(event)}>
      <Pencil aria-hidden size={18} />
    </Button>
  );
}
