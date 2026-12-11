/**
 * One unlocked read per call for every (variantId, menuItemId) pair (BRIEF-090 P-4).
 * Never joins menu tables (P-1 / NEST-94): callers pass the menu item id alongside each variant.
 */
export const FIND_BLOCKED_INGREDIENTS_SQL = `
  SELECT DISTINCT
    p.variant_id AS "variantId",
    i.id AS "inventoryItemId",
    i.name AS "name",
    i.container_name AS "containerName",
    i.container_size::text AS "containerSize",
    i.unit AS "unit"
  FROM unnest($1::uuid[], $2::uuid[]) AS p(variant_id, menu_item_id)
  JOIN menu_variant_ingredient mvi ON mvi.menu_item_variant_id = p.variant_id
  JOIN inventory_item i ON i.id = mvi.inventory_item_id
  WHERE i.category IN ('A', 'B')
    AND i.is_active = TRUE
    AND i.auto_86_enabled = TRUE
    AND i.quantity_on_hand <= 0
    AND NOT EXISTS (
      SELECT 1
      FROM stock_override so
      WHERE so.inventory_item_id = i.id
        AND so.menu_item_id = p.menu_item_id
        AND so.cleared_at IS NULL
    )
  ORDER BY p.variant_id ASC, i.id ASC
`;

/** Plain SELECT run after lockItems() inside the order transaction (BRIEF-090 P-5). */
export const FIND_OPEN_OVERRIDES_FOR_PAIRS_SQL = `
  SELECT DISTINCT
    so.inventory_item_id AS "inventoryItemId",
    so.menu_item_id AS "menuItemId"
  FROM unnest($1::uuid[], $2::uuid[]) AS p(inventory_item_id, menu_item_id)
  JOIN stock_override so
    ON so.inventory_item_id = p.inventory_item_id
   AND so.menu_item_id = p.menu_item_id
  WHERE so.cleared_at IS NULL
`;

/** Clears open overrides when stock crosses back above 0 under FOR UPDATE (BRIEF-090 P-12, L3). */
export const CLEAR_OPEN_OVERRIDES_SQL = `
  UPDATE stock_override
  SET cleared_at = NOW()
  WHERE inventory_item_id = ANY($1::uuid[])
    AND cleared_at IS NULL
`;

// BRIEF-094 P-3 (L2): an open with a previous settles every still-open claim on the item; cleared_at is not touched.
export const MARK_OVERRIDES_MET_SQL = `
  UPDATE stock_override
  SET status = 'met', unmet_qty = NULL, resolved_by_type = 'container_open', resolved_by_id = $2
  WHERE inventory_item_id = $1
    AND status = 'open'
`;

export const MARK_OVERRIDES_UNMET_SQL = `
  UPDATE stock_override
  SET status = 'unmet',
      unmet_qty = LEAST(COALESCE(claimed_qty, $3::numeric), $3::numeric),
      resolved_by_type = 'container_open',
      resolved_by_id = $2
  WHERE inventory_item_id = $1
    AND status = 'open'
`;

// BRIEF-094 P-4: an undone open hands its claims back to the next open or count.
export const REOPEN_OVERRIDES_SQL = `
  UPDATE stock_override
  SET status = 'open', unmet_qty = NULL, resolved_by_type = NULL, resolved_by_id = NULL
  WHERE resolved_by_type = 'container_open'
    AND resolved_by_id = $1
`;

// BRIEF-096 P-5: every still-open claim on a counted item, read under the item locks. Each one must settle, so
// the read is never cut short: one row past the cap fails the confirm instead (NEST-44).
export const MAX_OVERRIDES_TO_SETTLE = 5000;
export const FIND_OPEN_OVERRIDES_OF_ITEMS_SQL = `
  SELECT id, inventory_item_id AS "inventoryItemId", claimed_qty::text AS "claimedQty", system_qty::text AS "systemQty"
  FROM stock_override
  WHERE inventory_item_id = ANY($1::uuid[])
    AND status = 'open'
  ORDER BY inventory_item_id ASC, created_at ASC, id ASC
  LIMIT ${MAX_OVERRIDES_TO_SETTLE + 1}
`;

// BRIEF-096 P-5: one statement for the whole count; cleared_at is not touched.
export const SETTLE_OVERRIDES_AT_COUNT_SQL = `
  UPDATE stock_override s
  SET status = v.status, unmet_qty = v.unmet_qty, resolved_by_type = 'count', resolved_by_id = $1
  FROM unnest($2::uuid[], $3::text[], $4::numeric[]) AS v(id, status, unmet_qty)
  WHERE s.id = v.id
    AND s.status = 'open'
`;
