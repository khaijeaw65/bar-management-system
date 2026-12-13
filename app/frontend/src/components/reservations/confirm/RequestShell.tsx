"use client";

import { Drawer, Modal } from "@heroui/react";
import type { ReactNode } from "react";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";

interface RequestShellProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
}

// BRIEF-129 P-8: a dialog on the POS; below 640 px a bottom sheet (BookingsDrawer pattern, pos390 ·5, ·10).
export function RequestShell({ title, onClose, children, footer }: Readonly<RequestShellProps>) {
  const phone = useMedia(PHONE_QUERY);
  const onOpenChange = (open: boolean) => {
    if (!open) onClose();
  };
  if (phone) {
    return (
      <Drawer.Backdrop isOpen onOpenChange={onOpenChange}>
        <Drawer.Content placement="bottom">
          <Drawer.Dialog className="flex max-h-full flex-col gap-3">
            <Drawer.Header>
              <Drawer.Heading className="text-heading">{title}</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="flex min-h-0 flex-col gap-3 p-1">{children}</Drawer.Body>
            <Drawer.Footer className="flex flex-col gap-2">{footer}</Drawer.Footer>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    );
  }
  return (
    <Modal.Backdrop isOpen onOpenChange={onOpenChange}>
      <Modal.Container size="lg" scroll="inside">
        <Modal.Dialog className="flex max-w-160 flex-col gap-3">
          <Modal.Heading className="text-heading">{title}</Modal.Heading>
          <Modal.Body className="flex min-h-0 flex-col gap-3 p-1">{children}</Modal.Body>
          {footer}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
