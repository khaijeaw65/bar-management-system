"use client";

import { Button, Drawer, Modal } from "@heroui/react";
import { useIsPhone } from "../../../../stock/_hooks/useIsPhone";
import { CategoriesBody } from "./CategoriesBody";

const TITLE = "จัดการหมวดอีเวนต์";

// cms·9 as a dialog, cms·20 as a bottom sheet on a phone. Every change is already saved, so only ปิด.
export function CategoriesDialog({ onClose }: Readonly<{ onClose: () => void }>) {
  const phone = useIsPhone();
  const changed = (open: boolean) => {
    if (!open) onClose();
  };
  const close = <Button variant="secondary" className="min-h-11" onPress={onClose}>ปิด</Button>;

  if (phone) {
    return (
      <Drawer.Backdrop isOpen onOpenChange={changed}>
        <Drawer.Content placement="bottom">
          <Drawer.Dialog>
            <Drawer.Header>
              <Drawer.Heading>{TITLE}</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="flex flex-col gap-3 p-1">
              <CategoriesBody />
            </Drawer.Body>
            <Drawer.Footer>{close}</Drawer.Footer>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    );
  }
  return (
    <Modal.Backdrop isOpen onOpenChange={changed}>
      <Modal.Container size="md" scroll="inside">
        <Modal.Dialog className="flex max-w-140 flex-col gap-3">
          <Modal.Heading className="text-heading">{TITLE}</Modal.Heading>
          <Modal.Body className="flex min-h-0 flex-col gap-3 p-1">
            <CategoriesBody />
          </Modal.Body>
          <div className="flex justify-end">{close}</div>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
