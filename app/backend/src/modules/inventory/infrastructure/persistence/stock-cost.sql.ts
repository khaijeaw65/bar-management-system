// BRIEF-131 P-2: order tables are read by SQL only; inventory imports no order module (as stock-loss.sql.ts).

// $1–$2 business dates, $3 = only lines placed before this instant (null = all).
export const LINE_COSTS_SQL = `
  WITH lines AS (
    SELECT i.id, i.cancel_kind, i.quantity, v.menu_item_id
    FROM order_item i
    JOIN order_ticket t ON t.id = i.ticket_id
    JOIN order_record o ON o.id = t.order_id
    JOIN menu_item_variant v ON v.id = i.menu_item_variant_id
    WHERE o.business_date BETWEEN $1::date AND $2::date
      AND ($3::timestamptz IS NULL OR i.created_at < $3::timestamptz)
  ),
  moves AS (
    SELECT x.reference_id AS line_id, x.tx_type,
           SUM(-x.delta_quantity * COALESCE(x.unit_cost_snapshot, 0)) AS cost,
           BOOL_OR(x.unit_cost_snapshot IS NULL) AS uncosted
    FROM inventory_transaction x
    JOIN lines l ON l.id = x.reference_id
    WHERE x.reference_type = 'order_item' AND x.tx_type IN ('usage', 'waste')
    GROUP BY x.reference_id, x.tx_type
  ),
  -- A voided line cost something only if it was made, which is what its waste rows say.
  bucketed AS (
    SELECT l.menu_item_id, l.quantity,
           CASE WHEN l.cancel_kind IS NULL THEN 'sold'
                WHEN l.cancel_kind = 'comp' THEN 'comp'
                WHEN m.line_id IS NOT NULL THEN 'waste'
                ELSE 'returned' END AS bucket,
           COALESCE(m.cost, 0) AS cost,
           COALESCE(m.uncosted, FALSE) AS uncosted
    FROM lines l
    LEFT JOIN moves m ON m.line_id = l.id
      AND m.tx_type = CASE WHEN l.cancel_kind = 'void' THEN 'waste' ELSE 'usage' END::inv_tx_type
  )
  SELECT bucket, menu_item_id AS "menuItemId", ROUND(SUM(cost), 2)::text AS cost, COUNT(*)::int AS lines,
         SUM(quantity)::int AS quantity, (COUNT(*) FILTER (WHERE uncosted))::int AS "linesWithoutCost"
  FROM bucketed
  GROUP BY GROUPING SETS ((bucket), (bucket, menu_item_id))`;

// Rows not tied to an order line, on their own business day (the venue cut-off, as stock-loss.sql.ts).
// A count surplus and a manual addition are ignored; every loss row counts, so an undo cancels its open.
export const LOSS_COST_SQL = `
  WITH rules AS (SELECT business_day_cutoff FROM venue ORDER BY created_at LIMIT 1)
  SELECT ROUND(COALESCE(SUM(-x.delta_quantity * COALESCE(x.unit_cost_snapshot, 0)), 0), 2)::text AS loss
  FROM inventory_transaction x
  CROSS JOIN rules
  WHERE (x.tx_type = 'loss'
      OR (x.tx_type = 'count' AND x.delta_quantity < 0)
      OR (x.tx_type = 'adjustment' AND x.reference_type = 'manual' AND x.delta_quantity < 0))
    AND ((x.created_at AT TIME ZONE 'Asia/Bangkok') - rules.business_day_cutoff)::date
        BETWEEN $1::date AND $2::date`;
