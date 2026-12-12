// Order tables are read by SQL only, as reports.sql.ts: finance imports no order module.

/** Upper bound on the items list (NEST-44); a bar's menu is far smaller. */
export const PNL_ITEM_LIMIT = 500;

// Sold lines of business days $1–$2 placed before $3 (null = all), priced with their modifier deltas.
const SOLD_LINES = `
  WITH lines AS (
    SELECT i.id, i.quantity, i.unit_price_snapshot, v.menu_item_id, o.business_date
    FROM order_item i
    JOIN order_ticket t ON t.id = i.ticket_id
    JOIN order_record o ON o.id = t.order_id
    JOIN menu_item_variant v ON v.id = i.menu_item_variant_id
    WHERE i.cancel_kind IS NULL AND o.business_date BETWEEN $1::date AND $2::date
      AND ($3::timestamptz IS NULL OR i.created_at < $3::timestamptz)
  ),
  mods AS (
    SELECT m.order_item_id, SUM(m.price_delta_snapshot) AS delta
    FROM order_item_modifier m
    JOIN lines l ON l.id = m.order_item_id
    GROUP BY m.order_item_id
  ),
  sold AS (
    SELECT l.menu_item_id, l.quantity, l.business_date,
           l.quantity * (l.unit_price_snapshot + COALESCE(mods.delta, 0)) AS amount
    FROM lines l
    LEFT JOIN mods ON mods.order_item_id = l.id
  )`;

export const REVENUE_BY_MONTH_SQL = `${SOLD_LINES}
  SELECT to_char(business_date, 'YYYY-MM') AS month, ROUND(SUM(amount), 2)::text AS revenue
  FROM sold
  GROUP BY 1`;

export const ITEM_SALES_SQL = `${SOLD_LINES}
  SELECT mi.id AS "menuItemId", mi.name, SUM(s.quantity)::int AS quantity, ROUND(SUM(s.amount), 2)::text AS revenue,
         EXISTS (
           SELECT 1 FROM menu_variant_ingredient r
           JOIN menu_item_variant rv ON rv.id = r.menu_item_variant_id
           WHERE rv.menu_item_id = mi.id
         ) AS "hasRecipe"
  FROM sold s
  JOIN menu_item mi ON mi.id = s.menu_item_id
  WHERE mi.item_type <> 'charge'
  GROUP BY mi.id, mi.name
  ORDER BY mi.name, mi.id
  LIMIT ${PNL_ITEM_LIMIT}`;
