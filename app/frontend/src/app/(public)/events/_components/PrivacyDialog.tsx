"use client";

import { Button, Modal } from "@heroui/react";
import { useState } from "react";

/** P-9: [นโยบายความเป็นส่วนตัว] opens the venue's notice as plain text, line breaks kept. */
export function PrivacyDialog({ notice }: Readonly<{ notice: string }>) {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" className="w-fit px-0 text-text-accent underline" onPress={() => setOpen(true)}>
        นโยบายความเป็นส่วนตัว
      </Button>
      <Modal.Backdrop isOpen={isOpen} onOpenChange={setOpen}>
        <Modal.Container size="md">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading className="text-heading">นโยบายความเป็นส่วนตัว</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="whitespace-pre-line text-body text-text-body">{notice}</p>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </>
  );
}
