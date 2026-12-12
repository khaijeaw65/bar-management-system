"use client";

import { Button, FieldError, Label, Modal, TextArea, TextField } from "@heroui/react";
import type { MenuItem, MenuItemVariant } from "@bar/contracts";
import { useReducer } from "react";
import { formatTHB } from "@/lib/utils/format";
import { scaleMoney } from "@/lib/utils/money";
import type { NewLine } from "@/lib/order/cart";
import { lineFrom, selectionReady, tilePrice } from "@/lib/order/catalog";
import { createItemDraft, itemDraftReducer, type ItemDraft, type ItemDraftAction } from "@/lib/order/item-draft";
import { ItemVariantPicker } from "./ItemVariantPicker";
import { ModifierGroup } from "./ModifierGroup";
import { NameChips } from "./NameChips";
import { QtyStepper } from "./QtyStepper";

function SheetBody({
  item,
  variant,
  draft,
  names,
  canClaim,
  disconnected,
  dispatch,
  onAddName,
  onClaim,
}: Readonly<{
  item: MenuItem;
  variant: MenuItemVariant | undefined;
  draft: ItemDraft;
  names: readonly string[];
  canClaim: boolean;
  disconnected: boolean;
  dispatch: (action: ItemDraftAction) => void;
  onAddName: () => void;
  onClaim?: (item: MenuItem) => void;
}>) {
  return (
    <Modal.Body className="flex flex-col gap-4">
      <p className="text-small text-text-muted">{tilePrice(item)}</p>
      {item.variants.length > 0 ? (
        <ItemVariantPicker
          item={item}
          variantId={draft.variantId}
          canClaim={canClaim}
          disconnected={disconnected}
          onChange={(variantId) => dispatch({ type: "variant", variantId })}
          onClaim={onClaim}
        />
      ) : null}
      {variant?.modifierGroups.map((group) => (
        <ModifierGroup key={group.id} group={group} optionIds={draft.optionIds} onChange={(optionIds) => dispatch({ type: "options", optionIds })} />
      ))}
      <NameChips
        names={names}
        who={draft.who}
        draft={draft.name}
        naming={draft.naming}
        onWho={(name) => dispatch({ type: "who", name })}
        onDraft={(value) => dispatch({ type: "name", value })}
        onNaming={(open) => dispatch({ type: "naming", open })}
        onAdd={onAddName}
      />
      <TextField value={draft.notes} isInvalid={draft.notes.length > 500} onChange={(value) => dispatch({ type: "notes", value })}>
        <Label>หมายเหตุ (ไม่บังคับ)</Label>
        <TextArea placeholder="เช่น หวานน้อย" />
        {draft.notes.length > 500 ? <FieldError>โน้ตยาวเกินไป</FieldError> : null}
      </TextField>
    </Modal.Body>
  );
}

interface ItemSheetProps {
  item: MenuItem;
  names: readonly string[];
  canClaim?: boolean;
  disconnected?: boolean;
  onClose: () => void;
  onRemember: (name: string) => void;
  onAdd: (line: NewLine) => void;
  onClaim?: (item: MenuItem) => void;
}

export function ItemSheet({
  item,
  names,
  canClaim = false,
  disconnected = false,
  onClose,
  onRemember,
  onAdd,
  onClaim,
}: Readonly<ItemSheetProps>) {
  const [draft, dispatch] = useReducer(itemDraftReducer, item, createItemDraft);
  const variant = item.variants.find((entry) => entry.id === draft.variantId) ?? item.variants[0];
  const variantBlocked = (variant?.blockedBy?.length ?? 0) > 0;
  const ready = variant ? !variantBlocked && selectionReady(variant, draft.optionIds) && draft.notes.length <= 500 : false;
  const preview = variant
    ? scaleMoney(lineFrom(item, variant, draft.optionIds, draft.who, draft.notes, draft.quantity).unitPrice, draft.quantity)
    : item.basePrice;

  function addName(): void {
    const name = draft.name.trim();
    if (!name || name.length > 30) return;
    onRemember(name);
    dispatch({ type: "who", name });
  }

  function addLine(): void {
    if (!variant || !ready) return;
    onAdd(lineFrom(item, variant, draft.optionIds, draft.who, draft.notes, draft.quantity));
  }

  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal.Container size="lg">
        <Modal.Dialog aria-label={item.name}>
          <Modal.Header>
            <Modal.Heading>{item.name}</Modal.Heading>
          </Modal.Header>
          <SheetBody
            item={item}
            variant={variant}
            draft={draft}
            names={names}
            canClaim={canClaim}
            disconnected={disconnected}
            dispatch={dispatch}
            onAddName={addName}
            onClaim={onClaim}
          />
          <Modal.Footer className="flex items-center gap-2">
            <QtyStepper value={draft.quantity} onChange={(quantity) => dispatch({ type: "quantity", quantity })} />
            <Button size="lg" variant="secondary" onPress={onClose}>
              ยกเลิก
            </Button>
            <Button size="lg" isDisabled={!ready} onPress={addLine}>
              เพิ่มลงตะกร้า · {formatTHB(preview)}
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
