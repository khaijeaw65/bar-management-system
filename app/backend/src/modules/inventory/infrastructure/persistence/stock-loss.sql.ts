// BRIEF-094 P-13: read-only venue values; inventory never imports VenueModule (cycle Venue → Order → Inventory).
export const VENUE_LOSS_RULES_SQL = `
  SELECT loss_threshold_pct::text AS "lossThresholdPct",
         business_day_cutoff::text AS "businessDayCutoff"
  FROM venue
  ORDER BY created_at
  LIMIT 1`;

export const LOSS_LIST_LIMIT = 500;
export const LOSS_OPENS_LIMIT = 200;
export const LOSS_CHILD_LIMIT = 2000;

// P-6: active measured opens in [$1, $2), plus count-settled unmet (BRIEF-096 P-9). Per open: explained, unmet from the overrides it resolved, and
// (missing − explained) × the snapshot of its negative loss row; a null cost counts 0. $3 = flagged only.
export const LOSS_LIST_SQL = `
  WITH opens AS (
    SELECT o.id, o.inventory_item_id, o.used_since_previous, o.missing, o.over_threshold, o.sold_beyond
    FROM container_open o
    WHERE o.undone_at IS NULL AND o.missing IS NOT NULL AND o.opened_at >= $1 AND o.opened_at < $2
  ),
  per_open AS (
    SELECT opens.*,
           COALESCE((SELECT SUM(e.qty) FROM loss_explanation e WHERE e.container_open_id = opens.id), 0) AS explained,
           COALESCE((SELECT SUM(s.unmet_qty) FROM stock_override s
                     WHERE s.resolved_by_type = 'container_open' AND s.resolved_by_id = opens.id), 0) AS unmet,
           COALESCE((SELECT t.unit_cost_snapshot FROM inventory_transaction t
                     WHERE t.tx_type = 'loss' AND t.reference_type = 'container_open'
                       AND t.reference_id = opens.id AND t.delta_quantity < 0
                     LIMIT 1), 0) AS loss_cost
    FROM opens
  ),
  open_items AS (
    SELECT p.inventory_item_id, COUNT(*)::int AS opens,
           SUM(p.used_since_previous) AS used, SUM(p.missing) AS missing,
           SUM(p.explained) AS explained, SUM(p.unmet) AS unmet,
           SUM((p.missing - p.explained) * p.loss_cost) AS open_value,
           BOOL_OR(p.over_threshold OR p.sold_beyond) AS open_flagged,
           BOOL_OR(p.over_threshold) AS over_threshold,
           BOOL_OR(p.sold_beyond) AS sold_beyond
    FROM per_open p
    GROUP BY p.inventory_item_id
  ),
  -- BRIEF-096 P-9: claims settled unmet by a count confirmed in the window; such an item gets a row of its own.
  count_unmet AS (
    SELECT s.inventory_item_id, SUM(s.unmet_qty) AS unmet
    FROM stock_override s JOIN stock_count c ON c.id = s.resolved_by_id
    WHERE s.resolved_by_type = 'count' AND s.status = 'unmet' AND c.confirmed_at >= $1 AND c.confirmed_at < $2
    GROUP BY s.inventory_item_id
  ),
  per_item AS (
    SELECT i.id, i.name, i.unit, COALESCE(o.opens, 0) AS opens,
           COALESCE(o.used, 0) AS used, COALESCE(o.missing, 0) AS missing, COALESCE(o.explained, 0) AS explained,
           COALESCE(o.unmet, 0) + COALESCE(cu.unmet, 0) AS unmet,
           COALESCE(o.open_value, 0)
             + (COALESCE(o.unmet, 0) + COALESCE(cu.unmet, 0)) * COALESCE(i.average_cost, 0) AS value,
           COALESCE(o.open_flagged, FALSE) OR COALESCE(o.unmet, 0) + COALESCE(cu.unmet, 0) > 0 AS flagged,
           COALESCE(o.over_threshold, FALSE) AS over_threshold,
           COALESCE(o.sold_beyond, FALSE) AS sold_beyond
    FROM inventory_item i
    LEFT JOIN open_items o ON o.inventory_item_id = i.id
    LEFT JOIN count_unmet cu ON cu.inventory_item_id = i.id
    WHERE o.inventory_item_id IS NOT NULL OR cu.inventory_item_id IS NOT NULL
  )
  SELECT id AS "inventoryItemId", name, unit, opens,
         used::numeric(14,3)::text AS used,
         missing::numeric(14,3)::text AS missing,
         explained::numeric(14,3)::text AS explained,
         unmet::numeric(14,3)::text AS "unmetQty",
         (missing - explained + unmet)::numeric(14,3)::text AS unaccounted,
         ROUND(value, 2)::numeric(14,2)::text AS "unaccountedValue",
         flagged, over_threshold AS "overThreshold", sold_beyond AS "soldBeyond"
  FROM per_item
  WHERE $3::boolean IS FALSE OR flagged
  ORDER BY value DESC, name ASC
  LIMIT ${LOSS_LIST_LIMIT}`;

export const LOSS_ITEM_SQL = `
  SELECT id, name, unit, container_name AS "containerName", container_size::text AS "containerSize"
  FROM inventory_item WHERE id = $1`;

// P-6 detail opens, newest first; size = the snapshot of the active open each one measured.
export const LOSS_ITEM_OPENS_SQL = `
  SELECT o.id, o.opened_at AS "openedAt", o.opened_by AS "openedBy",
         (SELECT p.container_size_snapshot FROM container_open p
          WHERE p.inventory_item_id = o.inventory_item_id AND p.undone_at IS NULL
            AND (p.opened_at, p.id) < (o.opened_at, o.id)
          ORDER BY p.opened_at DESC, p.id DESC LIMIT 1)::text AS size,
         o.used_since_previous::text AS used, o.missing::text AS missing, o.missing_pct::text AS pct,
         o.over_threshold AS "overThreshold", o.sold_beyond AS "soldBeyond"
  FROM container_open o
  WHERE o.inventory_item_id = $1 AND o.undone_at IS NULL AND o.missing IS NOT NULL
    AND o.opened_at >= $2 AND o.opened_at < $3
  ORDER BY o.opened_at DESC, o.id DESC
  LIMIT ${LOSS_OPENS_LIMIT}`;

export const LOSS_EXPLANATIONS_SQL = `
  SELECT id, container_open_id AS "containerOpenId", qty::text AS qty, reason, note,
         created_by AS "createdBy", created_at AS "createdAt"
  FROM loss_explanation WHERE container_open_id = ANY($1::uuid[])
  ORDER BY created_at ASC, id ASC
  LIMIT ${LOSS_CHILD_LIMIT}`;

export const LOSS_OVERRIDES_SQL = `
  SELECT id, menu_item_id AS "menuItemId", claimed_qty::text AS "claimedQty", status,
         unmet_qty::text AS "unmetQty", created_at AS "createdAt"
  FROM stock_override
  WHERE resolved_by_type = 'container_open' AND resolved_by_id = ANY($1::uuid[])
  ORDER BY created_at ASC, id ASC
  LIMIT ${LOSS_CHILD_LIMIT}`;

export const SUM_EXPLAINED_SQL = `
  SELECT COALESCE(SUM(qty), 0)::numeric(14,3)::text AS total FROM loss_explanation WHERE container_open_id = $1`;

// BRIEF-096 P-9: the item's overrides settled by a count confirmed in [$2, $3).
export const LOSS_COUNT_OVERRIDES_SQL = `
  SELECT s.id, s.menu_item_id AS "menuItemId", s.claimed_qty::text AS "claimedQty", s.status,
         s.unmet_qty::text AS "unmetQty", s.created_at AS "createdAt"
  FROM stock_override s JOIN stock_count c ON c.id = s.resolved_by_id
  WHERE s.inventory_item_id = $1 AND s.resolved_by_type = 'count'
    AND c.confirmed_at >= $2 AND c.confirmed_at < $3
  ORDER BY s.created_at ASC, s.id ASC
  LIMIT ${LOSS_CHILD_LIMIT}`;
