"use client";

import { Drawer, Modal } from "@heroui/react";
import type { ReactNode } from "react";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";

interface FinanceDialogFrameProps {
  heading: string;
  children: ReactNode;
  actions: ReactNode;
  onClose: () => void;
}

// AC 11: a dialog on the POS, a bottom sheet below 640 px (mirrors shift/_components/ShiftDialogFrame — FE-08 keeps
// that one private). The heading names the dialog.
export function FinanceDialogFrame({ heading, children, actions, onClose }: Readonly<FinanceDialogFrameProps>) {
  const isPhone = useMedia(PHONE_QUERY);
  const changed = (open: boolean) => {
    if (!open) onClose();
  };
  const actionRow = <div className="mt-2 grid grid-cols-2 gap-2.5">{actions}</div>;

  if (isPhone) {
    return (
      <Drawer.Backdrop isOpen onOpenChange={changed}>
        <Drawer.Content placement="bottom">
          <Drawer.Dialog aria-label={heading}>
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
        <Modal.Dialog aria-label={heading} className="flex max-w-130 flex-col gap-3">
          <Modal.Heading className="text-title">{heading}</Modal.Heading>
          {children}
          {actionRow}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
