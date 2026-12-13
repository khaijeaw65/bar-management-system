import type { MenuCategoryList, MenuItem, MenuItemList, MenuModifierGroup } from '@bar/contracts';

// CD-14 sample data. Arrays are deliberately out of sortOrder so the screen's sorting is exercised.
const UPDATED = '2026-12-01T10:00:00Z';

const cat = {
  beer: 'f0000001-0000-4000-8000-000000000001',
  cocktail: 'f0000001-0000-4000-8000-000000000002',
  highball: 'f0000001-0000-4000-8000-000000000003',
  charge: 'f0000001-0000-4000-8000-000000000004',
};

export const mockMenuCategories: MenuCategoryList = {
  items: [
    { id: cat.cocktail, name: 'ค็อกเทล', sortOrder: 2, isActive: true, itemCount: 3 },
    { id: cat.beer, name: 'เบียร์สด', sortOrder: 1, isActive: true, itemCount: 1 },
    { id: cat.charge, name: 'ค่าบริการ', sortOrder: 4, isActive: true, itemCount: 1 },
    { id: cat.highball, name: 'ไฮบอล', sortOrder: 3, isActive: true, itemCount: 1 },
  ],
};

const iceGroup: MenuModifierGroup = {
  id: 'f2000001-0000-4000-8000-000000000001',
  name: 'ระดับน้ำแข็ง',
  isRequired: true,
  minSelect: 1,
  maxSelect: 1,
  options: [
    { id: 'f3000001-0000-4000-8000-000000000001', name: 'ก้อนใหญ่', priceDelta: '0.00', isAvailable: true },
    { id: 'f3000001-0000-4000-8000-000000000002', name: 'ปกติ', priceDelta: '0.00', isAvailable: true },
    { id: 'f3000001-0000-4000-8000-000000000003', name: 'ไม่ใส่', priceDelta: '0.00', isAvailable: true },
  ],
};

const toppingGroup: MenuModifierGroup = {
  id: 'f2000001-0000-4000-8000-000000000002',
  name: 'ท็อปปิ้ง',
  isRequired: false,
  minSelect: 0,
  maxSelect: 2,
  options: [
    { id: 'f3000001-0000-4000-8000-000000000004', name: 'เชอร์รี่', priceDelta: '20.00', isAvailable: true },
    { id: 'f3000001-0000-4000-8000-000000000005', name: 'เปลือกส้ม', priceDelta: '10.00', isAvailable: true },
    { id: 'f3000001-0000-4000-8000-000000000006', name: 'อบควัน', priceDelta: '40.00', isAvailable: true },
  ],
};

interface ItemSeed {
  n: number;
  categoryId: string;
  name: string;
  sortOrder: number;
  price: string;
  variantName: string;
}

function simpleItem({ n, categoryId, name, sortOrder, price, variantName }: ItemSeed): MenuItem {
  const id = `f1000001-0000-4000-8000-00000000000${n}`;
  return {
    id,
    categoryId,
    name,
    description: null,
    imageUrl: null,
    itemType: 'simple',
    station: 'bar',
    isPromo: false,
    basePrice: price,
    sortOrder,
    availableNow: true,
    unavailableReason: null,
    windows: [],
    variants: [
      {
        id: `f4000001-0000-4000-8000-00000000000${n}`,
        name: variantName,
        price,
        isAvailable: true,
        modifierGroups: [],
      },
    ],
    updatedAt: UPDATED,
  };
}

const beer = simpleItem({
  n: 1,
  categoryId: cat.beer,
  name: 'ช้างดราฟต์',
  sortOrder: 1,
  price: '120.00',
  variantName: 'แก้ว',
});
const highball = simpleItem({
  n: 2,
  categoryId: cat.highball,
  name: 'Jameson ไฮบอล',
  sortOrder: 1,
  price: '180.00',
  variantName: 'แก้ว',
});

const oldFashioned: MenuItem = {
  ...simpleItem({
    n: 3,
    categoryId: cat.cocktail,
    name: 'โอลด์แฟชั่น',
    sortOrder: 1,
    price: '280.00',
    variantName: 'ปกติ',
  }),
  itemType: 'recipe',
  variants: [
    {
      id: 'f4000001-0000-4000-8000-000000000003',
      name: 'ปกติ',
      price: '280.00',
      isAvailable: true,
      modifierGroups: [iceGroup, toppingGroup],
    },
    {
      id: 'f4000001-0000-4000-8000-000000000013',
      name: 'ดับเบิล',
      price: '360.00',
      isAvailable: true,
      modifierGroups: [iceGroup, toppingGroup],
    },
  ],
};

const negroniBase = simpleItem({
  n: 4,
  categoryId: cat.cocktail,
  name: 'เนโกรนี',
  sortOrder: 2,
  price: '260.00',
  variantName: 'ปกติ',
});
const negroni: MenuItem = {
  ...negroniBase,
  itemType: 'recipe',
  availableNow: false,
  unavailableReason: 'sold_out',
  variants: negroniBase.variants.map((variant) => ({ ...variant, isAvailable: false })),
};

const margarita: MenuItem = {
  ...simpleItem({
    n: 5,
    categoryId: cat.cocktail,
    name: 'มาร์การิต้า โปร',
    sortOrder: 3,
    price: '199.00',
    variantName: 'แก้ว',
  }),
  itemType: 'recipe',
  isPromo: true,
  availableNow: false,
  unavailableReason: 'out_of_window',
  windows: [{ daysOfWeek: [5, 6], startTime: '22:00', endTime: '23:59' }],
};

const corkage: MenuItem = {
  ...simpleItem({
    n: 6,
    categoryId: cat.charge,
    name: 'ค่าเปิดขวด',
    sortOrder: 1,
    price: '300.00',
    variantName: 'ต่อขวด',
  }),
  itemType: 'charge',
  station: null,
};

export const mockMenuItems: MenuItemList = { items: [highball, negroni, corkage, oldFashioned, margarita, beer] };

let mockError = false;
let mockDelayMs = process.env.NODE_ENV === 'test' ? 0 : 300;

export function setMockMenuError(error: boolean): void {
  mockError = error;
}

export function setMockMenuDelayMs(ms: number): void {
  mockDelayMs = ms;
}

async function respond<T>(value: T): Promise<T> {
  if (mockDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, mockDelayMs));
  if (mockError) throw new Error('โหลดเมนูไม่สำเร็จ');
  return value;
}

export async function fetchMockMenuCategories(): Promise<MenuCategoryList> {
  return respond(mockMenuCategories);
}

export async function fetchMockMenuItems(): Promise<MenuItemList> {
  return respond(mockMenuItems);
}
