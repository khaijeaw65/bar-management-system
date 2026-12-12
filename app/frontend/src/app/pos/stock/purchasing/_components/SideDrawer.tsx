"use client";

import { Button } from "@heroui/react";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

interface SideDrawerProps {
  title: string;
  pending: boolean;
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
}

// Board drawer (Screen.dc.html:372-395): right side on desk, a full-width sheet on phone — the LossDrawer pattern.
// Focus moves in on open and back on close; Escape and the scrim close it, never while a save is in flight.
export function SideDrawer({ title, pending, onClose, footer, children }: Readonly<SideDrawerProps>) {
  const titleId = useId();
  const dialog = useRef<HTMLElement>(null);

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
        className="fixed inset-x-0 top-30 bottom-0 z-50 flex flex-col rounded-t-card bg-surface-overlay shadow-(--shadow-dialog) outline-none md:inset-y-0 md:left-auto md:w-120 md:rounded-none"
      >
        <header className="flex items-center gap-2 border-b border-line-hairline py-3.5 pr-3 pl-5">
          <h2 id={titleId} className="flex-1 text-title">
            {title}
          </h2>
          <Button isIconOnly variant="ghost" aria-label="ปิด" isDisabled={pending} onPress={onClose}>
            <X aria-hidden size={20} />
          </Button>
        </header>
        <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-5">{children}</div>
        <footer className="flex items-center gap-2.5 border-t border-line px-5 pt-3 pb-5">{footer}</footer>
      </aside>
    </>
  );
}
