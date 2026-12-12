import { useState } from 'react';
import { View } from 'react-native';
import { Button } from 'heroui-native';
import { SeatSheet } from './SeatSheet';

/**
 * CD-14 §7 FAB "+ ออเดอร์" (primary lg, right 16, above the tab bar). Shown to every signed-in
 * staff member in BRIEF-074; hiding it without `orders:create` is BRIEF-075 (brief §9 B1).
 */
export function OrderFab() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <View className="absolute right-4 bottom-4" pointerEvents="box-none">
        <Button
          testID="order-fab"
          size="lg"
          className="min-h-13 px-6 rounded-full bg-accent shadow-(--shadow-raised)"
          onPress={() => setIsOpen(true)}
        >
          <Button.Label className="text-base font-sans-bold text-text-on-accent">+ ออเดอร์</Button.Label>
        </Button>
      </View>
      {/* Always mounted: HeroUI only slides a sheet in when isOpen flips false → true. */}
      <SeatSheet isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
