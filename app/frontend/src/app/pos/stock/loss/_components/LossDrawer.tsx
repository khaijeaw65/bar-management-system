"use client";

import { Button } from "@heroui/react";
import { Check, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

interface LossDrawerProps {
  title: string;
  sub: string;
  saveLabel: string;
  pending: boolean;
  formError: string | null;
  onSave: () => void;
  onClose: () => void;
  children: ReactNode;
}

// CD-17 drawer (Screen.dc.html:328-352): right side on desk, a full-width sheet on phone (AC 10). The custom pattern of
// TicketDrawer (Builder's choice). Escape and ยกเลิก close it, never while a save is in flight.
export function LossDrawer({ title, sub, saveLabel, pending, formError, onSave, onClose, children }: Readonly<LossDrawerProps>) {
  const titleId = useId();
  const dialog = useRef<HTMLElement>(null);

  // Focus moves into the drawer when it opens and back to what opened it when it closes.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.focus();
    return () => opener?.focus();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  return (
    <>
      <div aria-hidden className="fixed inset-0 z-40 bg-(--scrim)" onClick={pending ? undefined : onClose} />
      <aside
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-x-0 top-30 bottom-0 z-50 flex flex-col rounded-t-card outline-none bg-surface-overlay shadow-(--shadow-dialog) md:inset-y-0 md:left-auto md:w-120 md:rounded-none"
      >
        <header className="flex items-start gap-2 border-b border-line-hairline py-3.5 pr-3 pl-5">
          <div className="flex flex-1 flex-col gap-0.5">
            <h2 id={titleId} className="text-title">
              {title}
            </h2>
            <p className="text-small text-text-muted">{sub}</p>
          </div>
          <Button isIconOnly variant="ghost" aria-label="ปิด" isDisabled={pending} onPress={onClose}>
            <X aria-hidden size={20} />
          </Button>
        </header>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">{children}</div>
        <footer className="flex flex-col gap-2 border-t border-line px-5 pt-3 pb-5">
          {formError ? (
            <p role="alert" className="text-small text-text-danger">
              {formError}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" fullWidth isDisabled={pending} onPress={onClose}>
              ยกเลิก
            </Button>
            <Button fullWidth isDisabled={pending} onPress={onSave}>
              {pending ? null : <Check aria-hidden size={18} />}
              {pending ? "กำลังบันทึก…" : saveLabel}
            </Button>
          </div>
        </footer>
      </aside>
    </>
  );
}
