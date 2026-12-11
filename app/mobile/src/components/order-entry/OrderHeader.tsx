import { Text, View } from 'react-native';
import { Button } from 'heroui-native';
import Svg, { Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';

export interface OrderHeaderProps {
  seatLabel: string | null;
  onBack: () => void;
}

/** CD-14 §7 pushed-screen header: back + "สั่งออเดอร์ — T3". */
export function OrderHeader({ seatLabel, onBack }: Readonly<OrderHeaderProps>) {
  const iconColor = useCSSVariable('--text-body');
  return (
    <View className="flex-row items-center gap-2 px-2 pb-3">
      <Button isIconOnly variant="ghost" accessibilityLabel="กลับ" className="min-h-11 min-w-11" onPress={onBack}>
        {/* Drawn with react-native-svg: lucide's ESM build is mocked per test file, and the locked menu test does not mock it. */}
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
          <Path
            d="m15 18-6-6 6-6"
            stroke={typeof iconColor === 'string' ? iconColor : undefined}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Button>
      <Text numberOfLines={1} className="flex-1 text-xl font-bold font-sans text-text-body">
        {seatLabel ? `สั่งออเดอร์ — ${seatLabel}` : 'สั่งออเดอร์'}
      </Text>
    </View>
  );
}
