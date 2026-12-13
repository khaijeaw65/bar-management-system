import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { BottomSheet, FieldError } from 'heroui-native';
import type { MenuItem } from '@bar/contracts';
import type { NewCartLine } from '../../lib/order/cart';
import {
  chooseVariant,
  createItemDraft,
  draftErrors,
  draftTotal,
  selectedVariant,
  setDraftQuantity,
  toggleOption,
  toNewCartLine,
} from '../../lib/order/item-draft';
import { useKeyboardVisible } from '../../hooks/useKeyboardVisible';
import { SheetScrollView, SheetTextInput, type SheetScrollViewRef } from '../ui/sheet-inputs';
import { ItemFooter } from './ItemFooter';
import { NamePicker } from './NamePicker';
import { OptionGroup } from './OptionGroup';
import { VariantPicker } from './VariantPicker';

export interface ItemSheetProps {
  /** The item being ordered; null keeps the sheet closed. */
  item: MenuItem | null;
  names: string[];
  onAdd: (line: NewCartLine) => void;
  onClose: () => void;
}

type ItemFormProps = Omit<ItemSheetProps, 'item' | 'onClose'> & { item: MenuItem };

/** Draft state lives here, keyed by item id, so each opened item starts from a fresh draft. */
function ItemForm({ item, names, onAdd }: Readonly<ItemFormProps>) {
  const [draft, setDraft] = useState(() => createItemDraft(item));
  const [showErrors, setShowErrors] = useState(false);
  const errors = showErrors ? draftErrors(item, draft) : {};
  const scrollRef = useRef<SheetScrollViewRef>(null);
  const keyboardVisible = useKeyboardVisible();
  // The sheet's only inputs (new name, notes) sit at the end: keep them in view above the keyboard (CD-14 §9).
  useEffect(() => {
    if (keyboardVisible) scrollRef.current?.scrollToEnd({ animated: true });
  }, [keyboardVisible]);
  // C1: a charge is billed to someone — the name comes first, the error shows at once (CD-14 cart·2).
  const nameMissing = item.itemType === 'charge' && draft.orderedByName === null;
  const add = () => {
    const line = toNewCartLine(item, draft);
    if (line) onAdd(line);
    else setShowErrors(true);
  };
  return (
    <View testID="item-sheet" className="flex-1">
      <SheetScrollView ref={scrollRef} contentContainerClassName="px-4 pb-4 gap-5" keyboardShouldPersistTaps="handled">
        <BottomSheet.Title className="text-lg font-sans-bold text-text-body">{item.name}</BottomSheet.Title>
        <VariantPicker
          variants={item.variants}
          value={draft.variantId}
          onChange={(id) => setDraft(chooseVariant(draft, id))}
        />
        {selectedVariant(item, draft).modifierGroups.map((group) => (
          <OptionGroup
            key={group.id}
            group={group}
            draft={draft}
            error={errors[group.id] ?? null}
            onToggle={(id) => setDraft(toggleOption(draft, group, id))}
          />
        ))}
        <NamePicker
          label={item.itemType === 'charge' ? 'คิดกับใคร?' : undefined}
          names={names}
          value={draft.orderedByName}
          onChange={(name) => setDraft({ ...draft, orderedByName: name })}
        />
        {nameMissing && <FieldError isInvalid>ค่าบริการต้องระบุชื่อลูกค้า</FieldError>}
        <SheetTextInput
          value={draft.notes}
          onChangeText={(notes) => setDraft({ ...draft, notes })}
          maxLength={500}
          placeholder="หมายเหตุ (ไม่บังคับ) เช่น หวานน้อย"
          className="min-h-11 font-sans"
        />
      </SheetScrollView>
      <ItemFooter
        quantity={draft.quantity}
        total={draftTotal(item, draft)}
        isDisabled={nameMissing}
        onQuantity={(qty) => setDraft(setDraftQuantity(draft, qty))}
        onAdd={add}
      />
    </View>
  );
}

/**
 * CD-14 item sheet — every item opens it (no quick add, §9). Errors show only after a failed add (item-sheet·2).
 * Stays mounted: HeroUI only slides a sheet in when isOpen flips false → true.
 * One snap point: gorhom lays content out at the tallest detent, so a lower one hides the sticky footer.
 * Scroll view and inputs come from ui/sheet-inputs (DR-061 Amendment 1): gorhom lifts the sheet above the keyboard,
 * and keyboardBlurBehavior restore brings it back to the 92% snap when the keyboard closes.
 */
export function ItemSheet({ item, names, onAdd, onClose }: Readonly<ItemSheetProps>) {
  return (
    <BottomSheet isOpen={item !== null} onOpenChange={(open) => !open && onClose()}>
      <BottomSheet.Portal>
        <BottomSheet.Overlay />
        <BottomSheet.Content
          snapPoints={['92%']}
          keyboardBlurBehavior="restore"
          enableDynamicSizing={false}
          enableOverDrag={false}
          contentContainerClassName="h-full"
          backgroundClassName="rounded-t-xl bg-surface-overlay"
        >
          {item && <ItemForm key={item.id} item={item} names={names} onAdd={onAdd} />}
        </BottomSheet.Content>
      </BottomSheet.Portal>
    </BottomSheet>
  );
}
