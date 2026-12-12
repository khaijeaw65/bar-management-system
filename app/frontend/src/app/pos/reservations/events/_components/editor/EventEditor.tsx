"use client";

import type { Event } from "@bar/contracts";
import { Modal } from "@heroui/react";
import { cn } from "@/lib/utils/cn";
import { useIsPhone } from "../../../../stock/_hooks/useIsPhone";
import { useEventEditor } from "../../_hooks/useEventEditor";
import { EditorActions } from "./EditorActions";
import { EditorAlert } from "./EditorAlert";
import { EditorForm } from "./EditorForm";

function titleOf(saved: Event | null, ticketed: boolean): string {
  if (saved) return `แก้อีเวนต์ · ${saved.title}`;
  return ticketed ? "อีเวนต์ใหม่ · ขายตั๋ว" : "อีเวนต์ใหม่";
}

interface EventEditorProps {
  event: Event | null;
  onClose: () => void;
  onManageCategories: () => void;
}

// cms·3, ·6, ·7: a dialog, full screen on a phone (P-8). Mounted once per open.
export function EventEditor({ event, onClose, onManageCategories }: Readonly<EventEditorProps>) {
  const editor = useEventEditor(event, onClose);
  const phone = useIsPhone();

  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal.Container size={phone ? "full" : "lg"} scroll="inside">
        <Modal.Dialog className={cn("flex flex-col gap-3", phone ? "rounded-none" : "max-w-160")}>
          <Modal.Heading className="text-heading">{titleOf(editor.saved, editor.draft.kind === "ticketed")}</Modal.Heading>
          <Modal.Body className="flex min-h-0 flex-col gap-3 p-1">
            <EditorAlert errors={editor.errors} failure={editor.failure} />
            <EditorForm editor={editor} onManageCategories={onManageCategories} />
          </Modal.Body>
          <EditorActions published={editor.saved?.status === "published"} busy={editor.busy} onClose={onClose} onSubmit={editor.submit} />
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
