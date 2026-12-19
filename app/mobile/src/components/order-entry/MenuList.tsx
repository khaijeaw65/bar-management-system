import { useState } from 'react';
import { FlatList, ScrollView, Text, View } from 'react-native';
import { Alert, Button, Chip, SearchField, Skeleton, cn } from 'heroui-native';
import type { MenuCategory, MenuItem } from '@bar/contracts';
import type { OrderMenu } from '../../hooks/useOrderMenu';
import { useConnectionBanner } from '../../hooks/useConnectionBanner';
import { filterItems } from '../../lib/order/menu-list';
import { ConnectionBanner } from '../ui/ConnectionBanner';
import { MenuRow } from './MenuRow';

export interface MenuListProps {
  menu: OrderMenu;
  /** itemId → quantity already in this visit's cart. */
  cartCounts: Record<string, number>;
  onPickItem: (item: MenuItem) => void;
}

/** CD-14 menu·8: ordering still works; the server re-checks on send. */
const MENU_STALE_NOTICE = 'สถานะเมนูอาจไม่ล่าสุด — ยังสั่งได้ ระบบตรวจของหมด / โปรหมดเวลาอีกครั้งตอนส่ง';

interface CategoryChipsProps {
  categories: MenuCategory[];
  selected: string | null;
  onSelect: (categoryId: string | null) => void;
}

function CategoryChips({ categories, selected, onSelect }: Readonly<CategoryChipsProps>) {
  const chips = [{ id: null, name: 'ทั้งหมด' }, ...categories];
  return (
    // Wrapped like the queue chips: a bare ScrollView next to the flex-1 list gets squeezed and clips the chips.
    <View className="shrink-0">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="px-4 py-1 gap-2">
        {chips.map((chip) => {
          const active = chip.id === selected;
          return (
            <Chip
              key={chip.id ?? 'all'}
              testID={`category-chip-${chip.id ?? 'all'}`}
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(chip.id)}
              className={cn(
                'px-4 rounded-full border min-h-11',
                active ? 'bg-accent-soft border-accent' : 'bg-surface-card border-line',
              )}
            >
              <Chip.Label className={cn('text-sm font-sans-semibold', active ? 'text-text-accent' : 'text-text-muted')}>
                {chip.name}
              </Chip.Label>
            </Chip>
          );
        })}
      </ScrollView>
    </View>
  );
}

function MenuMessage({ title, body }: Readonly<{ title: string; body: string }>) {
  return (
    <View className="items-center px-8 py-12 gap-1">
      <Text className="text-base font-sans-semibold text-text-body">{title}</Text>
      <Text className="text-sm font-sans text-text-muted text-center">{body}</Text>
    </View>
  );
}

/** CD-14 menu·1–4: search + category chips + rows; filtering never refetches (AC-4). */
export function MenuList({ menu, cartCounts, onPickItem }: Readonly<MenuListProps>) {
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const disconnected = useConnectionBanner();
  if (menu.isError) {
    return (
      <View className="p-4 gap-3">
        <Alert status="danger">
          <Alert.Content>
            <Alert.Title className="text-sm font-sans">โหลดเมนูไม่สำเร็จ</Alert.Title>
            <Alert.Description className="text-xs font-sans">
              ตรวจการเชื่อมต่อแล้วลองอีกครั้ง ตะกร้าที่เลือกไว้ยังอยู่
            </Alert.Description>
          </Alert.Content>
        </Alert>
        <Button variant="secondary" className="min-h-11" onPress={menu.refetch}>
          <Button.Label className="font-sans">ลองอีกครั้ง</Button.Label>
        </Button>
      </View>
    );
  }
  if (menu.isPending) {
    return (
      <View testID="menu-loading" className="p-4 gap-3">
        {[1, 2, 3, 4, 5].map((row) => (
          <Skeleton key={row} isLoading className="h-15 rounded-xl bg-surface-card" />
        ))}
      </View>
    );
  }
  const rows = filterItems(menu.items, categoryId, search);
  return (
    <View className="flex-1 gap-3">
      <View className="px-4">
        <SearchField value={search} onChange={setSearch}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input testID="menu-search-input" placeholder="ค้นหาเมนู" className="min-h-11 font-sans" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
      </View>
      <CategoryChips categories={menu.categories} selected={categoryId} onSelect={setCategoryId} />
      {disconnected && (
        <View className="px-4">
          <ConnectionBanner testID="menu-disconnected" body={MENU_STALE_NOTICE} />
        </View>
      )}
      <FlatList
        data={rows}
        extraData={cartCounts}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="pb-32"
        renderItem={({ item }) => <MenuRow item={item} inCart={cartCounts[item.id] ?? 0} onPress={onPickItem} />}
        ListEmptyComponent={<MenuMessage title="ไม่พบเมนูที่ค้นหา" body="ลองค้นหาด้วยคำอื่น หรือเลือกหมวด ทั้งหมด" />}
      />
    </View>
  );
}
