/**
 * Order, stock and expense rows for the P&L specs (BRIEF-131 §6), written by SQL.
 *
 * Prices: highball 150 (double 250) · nuts 80 · charge 100. Cost per ml: whisky 0.80 · soda 0.10.
 * A single highball takes 45 ml whisky + 100 ml soda = 46.00; a double 90 + 100 = 82.00.
 */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';

export const WHISKY_COST = '0.8000';
const SODA_COST = '0.1000';

export interface Variant {
  id: string;
  recipe: Array<{ itemId: string; quantity: number; cost: string }>;
}

export interface Catalog {
  whisky: string;
  soda: string;
  categoryId: string;
  highballItem: string;
  nutsItem: string;
  highball: Variant;
  highballDouble: Variant;
  nuts: Variant;
  gimlet: Variant;
  charge: Variant;
  modifierOption: string;
  visit: string;
  /** A visit whose bill is still open (no payment). */
  openVisit: string;
}

export interface LineInput {
  variant: Variant;
  day: string;
  quantity?: number;
  price: string;
  kind?: 'comp' | 'void';
  ticketStatus?: 'pending' | 'sent';
  station?: 'bar' | null;
  modifierDelta?: string;
  visitId?: string;
  createdAt?: Date;
  /** `undefined` = the recipe's cost; `null` = the usage rows carry no cost. */
  unitCost?: null;
}

export interface StockRowInput {
  itemId: string;
  type: 'purchase' | 'usage' | 'cancel' | 'waste' | 'adjustment' | 'count' | 'loss';
  delta: number;
  cost?: string | null;
  referenceType?: string;
  referenceId?: string;
  at?: string;
}

async function insertId(dataSource: DataSource, sql: string, params: unknown[]): Promise<string> {
  const rows: Array<{ id: string }> = await dataSource.query(sql, params);
  const id = rows[0]?.id;
  if (!id) throw new Error('insert returned no id');
  return id;
}

export async function insertStockItem(dataSource: DataSource, name: string, category: 'A' | 'B'): Promise<string> {
  return insertId(
    dataSource,
    `INSERT INTO inventory_item (name, category, unit, auto_86_enabled, average_cost)
     VALUES ($1, $2::inv_category, 'ml', false, 9.9999) RETURNING id`,
    [name, category],
  );
}

export async function insertMenuItem(
  dataSource: DataSource,
  categoryId: string,
  name: string,
  type: 'simple' | 'charge' = 'simple',
): Promise<string> {
  return insertId(
    dataSource,
    `INSERT INTO menu_item (category_id, name, item_type, kitchen_tag)
     VALUES ($1, $2, $3::item_type, $4::kitchen_station) RETURNING id`,
    [categoryId, name, type, type === 'charge' ? null : 'bar'],
  );
}

export async function insertVariant(
  dataSource: DataSource,
  menuItemId: string,
  name: string,
  recipe: Variant['recipe'] = [],
): Promise<Variant> {
  const id = await insertId(
    dataSource,
    `INSERT INTO menu_item_variant (menu_item_id, name, price) VALUES ($1, $2, 0) RETURNING id`,
    [menuItemId, name],
  );
  for (const use of recipe) {
    await dataSource.query(
      `INSERT INTO menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used)
       VALUES ($1, $2, $3)`,
      [id, use.itemId, use.quantity],
    );
  }
  return { id, recipe };
}

export async function buildCatalog(dataSource: DataSource): Promise<Catalog> {
  const whisky = await insertStockItem(dataSource, 'วิสกี้', 'A');
  const soda = await insertStockItem(dataSource, 'โซดา', 'B');
  const whiskyUse = (quantity: number) => ({ itemId: whisky, quantity, cost: WHISKY_COST });
  const sodaUse = (quantity: number) => ({ itemId: soda, quantity, cost: SODA_COST });
  const categoryId = await insertId(dataSource, `INSERT INTO menu_category (name) VALUES ('เครื่องดื่ม') RETURNING id`, []);
  const highballItem = await insertMenuItem(dataSource, categoryId, 'ไฮบอล');
  const nutsItem = await insertMenuItem(dataSource, categoryId, 'ถั่วทอด');
  const gimletItem = await insertMenuItem(dataSource, categoryId, 'กิมเล็ต');
  const chargeItem = await insertMenuItem(dataSource, categoryId, 'ค่าเปิดขวด', 'charge');
  const group = await insertId(dataSource, `INSERT INTO modifier_group (name) VALUES ('เพิ่ม') RETURNING id`, []);
  const seat = await insertId(dataSource, `INSERT INTO table_seat (label) VALUES ('P1') RETURNING id`, []);
  const visit = `INSERT INTO visit (table_seat_id, state) VALUES ($1, $2::visit_state) RETURNING id`;
  return {
    whisky,
    soda,
    categoryId,
    highballItem,
    nutsItem,
    highball: await insertVariant(dataSource, highballItem, 'แก้ว', [whiskyUse(45), sodaUse(100)]),
    highballDouble: await insertVariant(dataSource, highballItem, 'ดับเบิล', [whiskyUse(90), sodaUse(100)]),
    nuts: await insertVariant(dataSource, nutsItem, 'ถ้วย'),
    gimlet: await insertVariant(dataSource, gimletItem, 'แก้ว', [whiskyUse(45), sodaUse(100)]),
    charge: await insertVariant(dataSource, chargeItem, 'ครั้ง'),
    modifierOption: await insertId(
      dataSource,
      `INSERT INTO modifier_option (group_id, name, price_delta) VALUES ($1, 'มะนาว', 20.00) RETURNING id`,
      [group],
    ),
    visit: await insertId(dataSource, visit, [seat, 'closed']),
    openVisit: await insertId(dataSource, visit, [seat, 'active']),
  };
}

export async function insertStockRow(dataSource: DataSource, row: StockRowInput): Promise<void> {
  await dataSource.query(
    `INSERT INTO inventory_transaction
       (inventory_item_id, tx_type, delta_quantity, unit_cost_snapshot, reference_type, reference_id, created_at)
     VALUES ($1, $2::inv_tx_type, $3, $4, $5, $6, COALESCE($7::timestamptz, NOW()))`,
    [
      row.itemId,
      row.type,
      row.delta,
      row.cost === undefined ? WHISKY_COST : row.cost,
      row.referenceType ?? null,
      row.referenceId ?? null,
      row.at ?? null,
    ],
  );
}

let orderNumber = 0;

/** One order with one line, plus the stock rows BRIEF-087 writes for it (usage, then cancel or waste on a void). */
export async function placeLine(dataSource: DataSource, catalog: Catalog, line: LineInput): Promise<string> {
  orderNumber += 1;
  const orderId = await insertId(
    dataSource,
    `INSERT INTO order_record (visit_id, order_number, business_date) VALUES ($1, $2, $3) RETURNING id`,
    [line.visitId ?? catalog.visit, orderNumber, line.day],
  );
  const ticketId = await insertId(
    dataSource,
    `INSERT INTO order_ticket (order_id, station, status)
     VALUES ($1, $2::kitchen_station, $3::order_status) RETURNING id`,
    [orderId, line.station === undefined ? 'bar' : line.station, line.ticketStatus ?? 'sent'],
  );
  const lineId = await insertId(
    dataSource,
    `INSERT INTO order_item (ticket_id, menu_item_variant_id, item_name_snapshot, variant_name_snapshot, line_no,
       quantity, unit_price_snapshot, cancelled_at, cancel_kind, created_at)
     VALUES ($1, $2, 'รายการ', 'ปกติ', 1, $3, $4, $5, $6::item_adjustment, COALESCE($7::timestamptz, NOW()))
     RETURNING id`,
    [
      ticketId,
      line.variant.id,
      line.quantity ?? 1,
      line.price,
      line.kind ? new Date() : null,
      line.kind ?? null,
      line.createdAt ?? null,
    ],
  );
  if (line.modifierDelta) {
    await dataSource.query(
      `INSERT INTO order_item_modifier (order_item_id, modifier_option_id, option_name_snapshot, price_delta_snapshot)
       VALUES ($1, $2, 'มะนาว', $3)`,
      [lineId, catalog.modifierOption, line.modifierDelta],
    );
  }
  await insertLineStock(dataSource, lineId, line);
  return lineId;
}

async function insertLineStock(dataSource: DataSource, lineId: string, line: LineInput): Promise<void> {
  const madeAndVoided = line.kind === 'void' && line.ticketStatus !== 'pending';
  const cancelled = line.kind === 'void' && line.ticketStatus === 'pending';
  for (const use of line.variant.recipe) {
    const amount = use.quantity * (line.quantity ?? 1);
    const base = {
      itemId: use.itemId,
      cost: line.unitCost === null ? null : use.cost,
      referenceType: 'order_item',
      referenceId: lineId,
    };
    await insertStockRow(dataSource, { ...base, type: 'usage', delta: -amount });
    if (cancelled) await insertStockRow(dataSource, { ...base, type: 'cancel', delta: amount });
    if (madeAndVoided) {
      await insertStockRow(dataSource, { ...base, type: 'usage', delta: amount });
      await insertStockRow(dataSource, { ...base, type: 'waste', delta: -amount });
    }
  }
}

export async function insertExpense(
  dataSource: DataSource,
  input: { category: string; amount: string; on: string; deleted?: boolean },
): Promise<void> {
  await dataSource.query(
    `INSERT INTO expense (category_id, amount, incurred_on, deleted_at)
     SELECT id, $2, $3, $4 FROM expense_category WHERE name = $1`,
    [input.category, input.amount, input.on, input.deleted ? new Date() : null],
  );
}

export async function insertRecurring(
  dataSource: DataSource,
  input: { category: string; amount: string; from: string; until?: string },
): Promise<void> {
  await dataSource.query(
    `INSERT INTO recurring_expense (category_id, name, amount, active_from, active_until)
     SELECT id, name, $2, $3, $4 FROM expense_category WHERE name = $1`,
    [input.category, input.amount, input.from, input.until ?? null],
  );
}

export async function insertStockReceipt(dataSource: DataSource, itemId: string, day: string): Promise<void> {
  const receiptId = await insertId(
    dataSource,
    `INSERT INTO stock_receipt (client_key, source, received_at, total, payment_method, paid)
     VALUES ($1, 'cash_buy', $2, 900.00, 'cash', true) RETURNING id`,
    [randomUUID(), `${day}T12:00:00+07:00`],
  );
  await dataSource.query(
    `INSERT INTO stock_receipt_line (receipt_id, line_no, inventory_item_id, description, line_total, is_expense)
     VALUES ($1, 1, $2, 'วิสกี้', 660.00, false), ($1, 2, NULL, 'น้ำแข็ง', 240.00, true)`,
    [receiptId, itemId],
  );
  await insertStockRow(dataSource, {
    itemId,
    type: 'purchase',
    delta: 700,
    referenceType: 'stock_receipt',
    referenceId: receiptId,
    at: `${day}T12:00:00+07:00`,
  });
}

/**
 * November 2026: one line or row per P-2 / P-3 rule, lines on the 10th except one sold and one comped on the 30th;
 * a little October for the previous period. Hand totals are in the specs.
 */
export async function buildNovember(dataSource: DataSource, catalog: Catalog): Promise<void> {
  const place = (line: LineInput) => placeLine(dataSource, catalog, line);
  const { highball, highballDouble, nuts, gimlet, charge } = catalog;
  const day = '2026-11-10';
  await place({ variant: highball, day: '2026-11-30', quantity: 2, price: '150.00', modifierDelta: '20.00' });
  await place({ variant: highballDouble, day, price: '250.00' });
  await place({ variant: nuts, day, quantity: 3, price: '80.00' });
  await place({ variant: charge, day, price: '100.00', station: null });
  await place({ variant: gimlet, day: '2026-11-30', price: '150.00', kind: 'comp' });
  await place({ variant: highball, day, price: '150.00', kind: 'void' });
  await place({ variant: highball, day, price: '150.00', kind: 'void', ticketStatus: 'pending' });
  await place({ variant: highball, day, price: '150.00', visitId: catalog.openVisit, unitCost: null });
  await place({ variant: nuts, day, price: '80.00', kind: 'void' });
  await place({ variant: highball, day: '2026-10-15', price: '150.00' });
  await buildNovemberStockChecks(dataSource, catalog);
  await buildNovemberExpenses(dataSource);
}

async function buildNovemberStockChecks(dataSource: DataSource, catalog: Catalog): Promise<void> {
  const itemId = catalog.whisky;
  const at = '2026-11-10T20:00:00+07:00';
  const undone = randomUUID();
  const rows: StockRowInput[] = [
    { itemId, type: 'loss', delta: -100, referenceType: 'container_open', referenceId: randomUUID(), at },
    { itemId, type: 'loss', delta: -50, referenceType: 'container_open', referenceId: undone, at },
    { itemId, type: 'loss', delta: 50, referenceType: 'container_open', referenceId: undone, at },
    { itemId, type: 'count', delta: -20, referenceType: 'stock_count', referenceId: randomUUID(), at },
    { itemId, type: 'count', delta: 40, referenceType: 'stock_count', referenceId: randomUUID(), at },
    { itemId, type: 'adjustment', delta: -30, referenceType: 'manual', referenceId: randomUUID(), at },
    { itemId, type: 'adjustment', delta: 10, referenceType: 'manual', referenceId: randomUUID(), at },
    { itemId, type: 'adjustment', delta: -100, referenceType: 'stock_receipt', referenceId: randomUUID(), at },
    // Before the 06:00 cut-off: still the business day before.
    { itemId, type: 'loss', delta: -10, at: '2026-12-01T03:00:00+07:00' },
    { itemId, type: 'loss', delta: -5, at: '2026-11-01T05:00:00+07:00' },
  ];
  for (const row of rows) await insertStockRow(dataSource, row);
}

async function buildNovemberExpenses(dataSource: DataSource): Promise<void> {
  await insertExpense(dataSource, { category: 'ค่าน้ำค่าไฟ', amount: '300.00', on: '2026-11-30' });
  await insertExpense(dataSource, { category: 'อื่นๆ', amount: '200.00', on: '2026-11-23' });
  await insertExpense(dataSource, { category: 'อื่นๆ', amount: '999.00', on: '2026-11-12', deleted: true });
  await insertExpense(dataSource, { category: 'อื่นๆ', amount: '500.00', on: '2026-10-15' });
  await insertRecurring(dataSource, { category: 'ค่าเช่า', amount: '1000.00', from: '2026-10-01' });
  await insertRecurring(dataSource, { category: 'ค่าแรง', amount: '500.00', from: '2026-11-01', until: '2026-11-30' });
  await insertRecurring(dataSource, { category: 'ค่าซ่อม', amount: '700.00', from: '2026-09-01', until: '2026-10-31' });
  await insertRecurring(dataSource, { category: 'ค่านักดนตรี', amount: '800.00', from: '2026-12-01' });
}
