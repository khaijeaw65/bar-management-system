import type { InvCategory, InventoryUnit } from '@bar/contracts';

export const PO_ITEM_BY_IDS_SQL = `
  SELECT id, name, unit, container_name, container_size, purchase_unit, units_per_purchase, category, is_active
  FROM inventory_item
  WHERE id = ANY($1::uuid[])
`;

export interface IPoItemRow {
  id: string;
  name: string;
  unit: InventoryUnit;
  container_name: string | null;
  container_size: string | null;
  purchase_unit: string | null;
  units_per_purchase: string | null;
  category: InvCategory;
  is_active: boolean;
}
