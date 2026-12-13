"use client";

import { Button, Modal } from "@heroui/react";
import type { BlockedIngredient, MenuItem } from "@bar/contracts";
import { Package, RotateCcw, X } from "lucide-react";
import { claimCountLine, claimNote } from "@/lib/stock/claim";
import type { ClaimAlertKind } from "../_hooks/useStockClaim";
import { StockClaimAlert } from "./StockClaimAlert";
import { StockClaimQtyField } from "./StockClaimQtyField";

interface StockClaimModalProps {
  item: MenuItem;
  blockers: readonly BlockedIngredient[];
  isMulti: boolean;
  qty: string;
  fieldError: string | null;
  alert: ClaimAlertKind;
  disconnected: boolean;
  pending: boolean;
  onChangeQty: (value: string) => void;
  onStepQty: (delta: 1 | -1) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function StockClaimModal({
  item,
  blockers,
  isMulti,
  qty,
  fieldError,
  alert,
  disconnected,
  pending,
  onChangeQty,
  onStepQty,
  onClose,
  onSubmit,
}: Readonly<StockClaimModalProps>) {
  const title = `ยังมีของ — ${item.name}`;
  const locked = pending || disconnected || alert === "forbidden";
  const goDisabled = disconnected || alert === "forbidden";

  return (
    <Modal.Backdrop isOpen isDismissable={!pending} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal.Container className="w-105 max-w-full">
        <Modal.Dialog aria-label={title}>
          <Modal.Header className="flex flex-row items-start justify-between gap-3">
            <Modal.Heading className="line-clamp-2">{title}</Modal.Heading>
            <Button isIconOnly size="sm" variant="ghost" aria-label="ปิด" isDisabled={pending} onPress={onClose}>
              <X aria-hidden size={18} />
            </Button>
          </Modal.Header>
          <Modal.Body className="flex flex-col gap-4">
            <StockClaimAlert alert={alert} disconnected={disconnected} />
            <div className="flex items-center gap-2.5 rounded-card border border-line-hairline bg-surface-raised px-3.5 py-3">
              <Package aria-hidden size={16} className="shrink-0 text-text-muted" />
              <span className="text-body">{claimCountLine(blockers)}</span>
            </div>
            <StockClaimQtyField
              blocker={blockers[0] ?? null}
              isMulti={isMulti}
              qty={qty}
              fieldError={fieldError}
              locked={locked}
              onChange={onChangeQty}
              onStep={onStepQty}
            />
            <p className="text-small text-text-faint">{claimNote(blockers)}</p>
          </Modal.Body>
          <Modal.Footer className="flex justify-end gap-2">
            <Button size="lg" variant="secondary" isDisabled={locked} onPress={onClose}>
              ยกเลิก
            </Button>
            <Button size="lg" variant="primary" isPending={pending} isDisabled={goDisabled} onPress={onSubmit}>
              <RotateCcw aria-hidden size={16} />
              เปิดขายต่อ
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
