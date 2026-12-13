import { Text, View } from 'react-native';
import { Button, cn } from 'heroui-native';

export interface QtyStepperProps {
  value: number;
  onChange: (value: number) => void;
  size: 'md' | 'lg';
  testID?: string;
  /** Both buttons off (cart locked while sending — BRIEF-075 C5). */
  isDisabled?: boolean;
}

/** Custom stepper (HeroUI Native 1.0.10 has no NumberField — brief Builder's choice): two Buttons + text, 1–99. */
export function QtyStepper({ value, onChange, size, testID, isDisabled = false }: Readonly<QtyStepperProps>) {
  const box = size === 'lg' ? 'min-h-13 min-w-13' : 'min-h-11 min-w-11';
  return (
    <View testID={testID} className="flex-row items-center gap-2">
      <Button
        isIconOnly
        variant="secondary"
        accessibilityLabel="ลดจำนวน"
        isDisabled={isDisabled || value <= 1}
        className={box}
        onPress={() => onChange(value - 1)}
      >
        <Button.Label className="text-lg font-sans-bold">−</Button.Label>
      </Button>
      <Text
        className={cn(
          'text-center font-sans-bold text-text-body tabular-nums',
          size === 'lg' ? 'w-10 text-lg' : 'w-8 text-base',
        )}
      >
        {value}
      </Text>
      <Button
        isIconOnly
        variant="secondary"
        accessibilityLabel="เพิ่มจำนวน"
        isDisabled={isDisabled || value >= 99}
        className={box}
        onPress={() => onChange(value + 1)}
      >
        <Button.Label className="text-lg font-sans-bold">+</Button.Label>
      </Button>
    </View>
  );
}
