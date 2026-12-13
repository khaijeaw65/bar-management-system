"use client";

import { Drawer, Modal } from "@heroui/react";
import type { ReactNode } from "react";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";

interface ShiftDialogFrameProps {
  label: string;
  heading: string;
  children: ReactNode;
  actions: ReactNode;
  onClose: () => void;
}

// §8: a dialog on the POS (ConfirmDialog's Modal pattern), a bottom sheet below 640 px (CategoriesDialog's Drawer).
export function ShiftDialogFrame({ label, heading, children, actions, onClose }: Readonly<ShiftDialogFrameProps>) {
  const isPhone = useMedia(PHONE_QUERY);
  const changed = (open: boolean) => {
    if (!open) onClose();
  };
  const actionRow = <div className="mt-2 grid grid-cols-2 gap-2.5">{actions}</div>;

  if (isPhone) {
    return (
      <Drawer.Backdrop isOpen onOpenChange={changed}>
        <Drawer.Content placement="bottom">
          <Drawer.Dialog aria-label={label}>
            <Drawer.Header>
              <Drawer.Heading className="text-title">{heading}</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="flex flex-col gap-3 p-1">{children}</Drawer.Body>
            <Drawer.Footer className="block">{actionRow}</Drawer.Footer>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    );
  }
  return (
    <Modal.Backdrop isOpen onOpenChange={changed}>
      <Modal.Container size="md" scroll="inside">
        <Modal.Dialog aria-label={label} className="flex max-w-130 flex-col gap-3">
          <Modal.Heading className="text-title">{heading}</Modal.Heading>
          {children}
          {actionRow}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
