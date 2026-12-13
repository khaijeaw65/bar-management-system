import { View } from 'react-native';
import { Button } from 'heroui-native';
import { formatMoney } from '../../lib/order/money';
import { QtyStepper } from './QtyStepper';

export interface ItemFooterProps {
  /** Charge item with no name yet (C1). */
  isDisabled: boolean;
  quantity: number;
  total: string;
  onQuantity: (quantity: number) => void;
  onAdd: () => void;
}

/** Sticky footer (item-sheet·1): qty stepper + add button with the live line total. */
export function ItemFooter({ quantity, total, isDisabled, onQuantity, onAdd }: Readonly<ItemFooterProps>) {
  return (
    <View className="flex-row items-center gap-3 px-4 pt-3 pb-8 border-t border-line-hairline">
      <QtyStepper testID="item-qty" size="md" value={quantity} onChange={onQuantity} />
      <Button testID="item-add" size="lg" isDisabled={isDisabled} className="flex-1 min-h-13 px-3 bg-accent" onPress={onAdd}>
        {/*
          One line at 360 px (B6 O5c): md stepper + text-sm leave the label ~180 dp, so it shrinks only
          slightly. minimumFontScale is iOS-only — Android shrinks as far as needed, hence the room.
        */}
        <Button.Label numberOfLines={1} adjustsFontSizeToFit className="text-sm font-sans-bold text-text-on-accent">
          {`เพิ่มลงตะกร้า · ${formatMoney(total)}`}
        </Button.Label>
      </Button>
    </View>
  );
}
