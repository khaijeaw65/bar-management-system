// BRIEF-108 P-1 / NEST-44: the newest 200 claims, no cursor (§11 Q5).
export const OVERRIDE_REVIEW_LIMIT = 200;

// One query over stock_override + inventory_item + the resolving open or count — no menu join (NEST-94).
// unmetValue: ROUND(unmet × average cost, 2), a missing cost counts 0 (count-math.ts rule); null while unmet is null.
const REVIEW_SELECT = `
  SELECT s.id, s.inventory_item_id AS "inventoryItemId", i.name AS "itemName", i.unit,
         i.container_name AS "containerName", i.container_size::text AS "containerSize",
         s.menu_item_id AS "menuItemId", s.staff_id AS "staffId", s.created_at AS "createdAt",
         s.system_qty::text AS "systemQty", s.claimed_qty::text AS "claimedQty", s.status,
         s.unmet_qty::text AS "unmetQty",
         CASE WHEN s.unmet_qty IS NULL THEN NULL
              ELSE ROUND(s.unmet_qty * COALESCE(i.average_cost, 0), 2)::text END AS "unmetValue",
         s.resolved_by_type AS "resolvedByType",
         CASE s.resolved_by_type WHEN 'container_open' THEN o.opened_at WHEN 'count' THEN c.confirmed_at END
           AS "resolvedAt",
         s.cleared_at AS "clearedAt", s.checked_by AS "checkedBy", s.checked_at AS "checkedAt",
         s.check_note AS "checkNote"
  FROM stock_override s
  JOIN inventory_item i ON i.id = s.inventory_item_id
  LEFT JOIN container_open o ON s.resolved_by_type = 'container_open' AND o.id = s.resolved_by_id
  LEFT JOIN stock_count c ON s.resolved_by_type = 'count' AND c.id = s.resolved_by_id`;

export const LIST_OVERRIDES_SQL = `${REVIEW_SELECT}
  WHERE ($1::varchar IS NULL OR s.status = $1::varchar)
  ORDER BY s.created_at DESC, s.id DESC
  LIMIT ${OVERRIDE_REVIEW_LIMIT}`;

export const FIND_OVERRIDE_SQL = `${REVIEW_SELECT}
  WHERE s.id = $1`;
