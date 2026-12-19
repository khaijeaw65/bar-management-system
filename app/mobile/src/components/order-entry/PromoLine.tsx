import { Text, View } from 'react-native';
import { cn } from 'heroui-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';

export interface PromoLineProps {
  label: string;
  /** In its window: accent; waiting for the window: faint (CD-14 menu·7). */
  live: boolean;
}

/** Time-window sub-line under a promo item's name (DR-010). */
export function PromoLine({ label, live }: Readonly<PromoLineProps>) {
  const color = useCSSVariable(live ? '--text-accent' : '--text-faint');
  const stroke = typeof color === 'string' ? color : undefined;
  return (
    <View className="flex-row items-center gap-1">
      {/* Drawn with react-native-svg, as in OrderHeader: the menu route's tests do not mock lucide's ESM build. */}
      <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={10} stroke={stroke} strokeWidth={2} />
        <Path d="M12 6v6l4 2" stroke={stroke} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <Text className={cn('text-sm font-sans', live ? 'text-text-accent' : 'text-text-faint')}>{label}</Text>
    </View>
  );
}
