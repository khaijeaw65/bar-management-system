// BRIEF-094 P-9: keyset by (created_at, id) — precedent notification.typeorm-repository.ts:33-37.
export const HISTORY_PAGE_SQL = `
  SELECT t.id, t.inventory_item_id AS "inventoryItemId", i.name AS "itemName", t.tx_type AS "txType",
         t.delta_quantity::text AS "deltaQuantity", t.reason, t.notes,
         t.unit_cost_snapshot::text AS "unitCostSnapshot", t.reference_type AS "referenceType",
         t.reference_id AS "referenceId", t.created_by AS "createdBy", t.created_at AS "createdAt"
  FROM inventory_transaction t
  JOIN inventory_item i ON i.id = t.inventory_item_id
  WHERE ($1::uuid IS NULL OR t.inventory_item_id = $1::uuid)
    AND ($2::inv_tx_type IS NULL OR t.tx_type = $2::inv_tx_type)
    AND ($3::uuid IS NULL
         OR (t.created_at, t.id) < (SELECT c.created_at, c.id FROM inventory_transaction c WHERE c.id = $3::uuid))
  ORDER BY t.created_at DESC, t.id DESC
  LIMIT $4`;

export const HISTORY_ROW_EXISTS_SQL = `SELECT 1 FROM inventory_transaction WHERE id = $1`;
