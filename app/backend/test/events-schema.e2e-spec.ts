import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { MigrationInterface } from 'typeorm';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { DEFAULT_POLICY_IDS } from '../src/modules/iam/domain/default-groups.js';
import { migrations } from '../src/providers/database/migrations.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const EVENTS_TABLES = [
  'event',
  'event_category',
  'payment_refund',
  'reservation',
  'reservation_payment',
  'reservation_seat',
  'venue_photo',
  'venue_profile',
];

const EVENTS_INDEXES = [
  'idx_event_starts',
  'idx_reservation_purge',
  'idx_reservation_starts',
  'idx_venue_photo_active',
  'uq_event_category_name_active',
  'uq_venue_profile_single',
];

const EVENTS_TRIGGERS = [
  'trg_event_category_updated_at',
  'trg_event_updated_at',
  'trg_reservation_payment_updated_at',
  'trg_reservation_updated_at',
  'trg_venue_photo_updated_at',
  'trg_venue_profile_updated_at',
];

const BOOKING_COLUMNS = ['booking_horizon_months', 'booking_show_before_min', 'deposit_per_head'];

describe('Events schema migration (e2e, BRIEF-093 AC 1-2)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let accessToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await app.listen(0, '127.0.0.1');
    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    const ownerId = await insertStaff(dataSource, 'Owner');
    accessToken = (await staffSession(app, ownerId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
  });

  it('AC 1: creates the 8 tables, the venue and payment columns, the FK, 6 indexes, 6 triggers and the seeds', async () => {
    await expectEventsSchemaPresent();
  });

  it('AC 1: down removes all of it and keeps payment rows; up gives an existing venue the defaults and reseeds the profile', async () => {
    await dataSource.query(`UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'`);
    const paymentId = await completedCashPayment();
    const before = await paymentRow(paymentId);
    const eventsCore = registeredMigration('EventsCore1764100000000');
    // ticket_hold / ticket point at event, so TicketingCore goes down first and comes back last.
    const ticketingCore = registeredMigration('TicketingCore1764500000000');
    const runner = dataSource.createQueryRunner();
    let venueId: string | undefined;
    try {
      await ticketingCore.down(runner);
      await eventsCore.down(runner);
      expect(await existingTables()).toEqual([]);
      expect(await bookingColumns()).toEqual([]);
      expect(await reservationPaymentColumn()).toEqual([]);
      expect(await eventsPermissionCodes()).toEqual([]);
      expect(await paymentRow(paymentId)).toEqual(before);
      const inserted: Array<{ id: string }> = await dataSource.query(
        `INSERT INTO venue (name, slug) VALUES ('Events down test', 'events-down-test') RETURNING id`,
      );
      venueId = inserted[0]?.id;
    } finally {
      await eventsCore.up(runner);
      await ticketingCore.up(runner);
      await runner.release();
    }

    const venues: Array<Record<string, unknown>> = await dataSource.query(
      `SELECT booking_show_before_min, deposit_per_head, booking_horizon_months FROM venue WHERE id = $1`,
      [venueId],
    );
    expect(venues).toEqual([{ booking_show_before_min: 60, deposit_per_head: null, booking_horizon_months: 6 }]);
    const first: Array<{ name: string }> = await dataSource.query(`SELECT name FROM venue ORDER BY created_at, id LIMIT 1`);
    const profiles: Array<{ name: string }> = await dataSource.query(`SELECT name FROM venue_profile`);
    expect(profiles).toEqual([{ name: first[0]?.name }]);
    expect(await paymentRow(paymentId)).toEqual(before);
    await expectEventsSchemaPresent();
    await dataSource.query(`DELETE FROM venue WHERE id = $1`, [venueId]);
  });

  it('AC 2: seeds event:manage for ทั้งหมด + จัดการร้าน and reservation:write for all three policies', async () => {
    const rows: Array<{ policy_id: string; code: string }> = await dataSource.query(
      `SELECT pp.policy_id, p.resource || ':' || p.action AS code
         FROM policy_permission pp
         JOIN permission p ON p.id = pp.permission_id
        WHERE (p.resource, p.action) IN (('event', 'manage'), ('reservation', 'write'))
        ORDER BY pp.policy_id, code`,
    );
    expect(rows).toEqual([
      { policy_id: DEFAULT_POLICY_IDS.all, code: 'event:manage' },
      { policy_id: DEFAULT_POLICY_IDS.all, code: 'reservation:write' },
      { policy_id: DEFAULT_POLICY_IDS.manager, code: 'event:manage' },
      { policy_id: DEFAULT_POLICY_IDS.manager, code: 'reservation:write' },
      { policy_id: DEFAULT_POLICY_IDS.staff, code: 'reservation:write' },
    ]);
  });

  it('AC 2: an Owner sees both codes in GET /api/me/permissions', async () => {
    const response = await request(app.getHttpServer()).get('/api/me/permissions').set(auth()).expect(200);
    expect(response.body.data.permissions).toEqual(expect.arrayContaining(['event:manage', 'reservation:write']));
  });

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }

  async function expectEventsSchemaPresent(): Promise<void> {
    expect(await existingTables()).toEqual(EVENTS_TABLES);
    expect(await bookingColumns()).toEqual([
      { column_name: 'booking_horizon_months', data_type: 'integer', column_default: '6', is_nullable: 'NO', numeric_precision: 32, numeric_scale: 0 },
      { column_name: 'booking_show_before_min', data_type: 'integer', column_default: '60', is_nullable: 'NO', numeric_precision: 32, numeric_scale: 0 },
      { column_name: 'deposit_per_head', data_type: 'numeric', column_default: null, is_nullable: 'YES', numeric_precision: 12, numeric_scale: 2 },
    ]);
    expect(await reservationPaymentColumn()).toEqual([{ data_type: 'uuid', is_nullable: 'YES' }]);
    const fks: Array<{ conname: string; target: string }> = await dataSource.query(
      `SELECT conname, confrelid::regclass::text AS target FROM pg_constraint
        WHERE conname = 'payment_reservation_payment_fk' AND contype = 'f'`,
    );
    expect(fks).toEqual([{ conname: 'payment_reservation_payment_fk', target: 'reservation_payment' }]);
    const indexes: Array<{ indexname: string }> = await dataSource.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = ANY($1::text[]) ORDER BY indexname`,
      [EVENTS_INDEXES],
    );
    expect(indexes.map((row) => row.indexname)).toEqual(EVENTS_INDEXES);
    const triggers: Array<{ tgname: string }> = await dataSource.query(
      `SELECT tgname FROM pg_trigger WHERE NOT tgisinternal AND tgname = ANY($1::text[]) ORDER BY tgname`,
      [EVENTS_TRIGGERS],
    );
    expect(triggers.map((row) => row.tgname)).toEqual(EVENTS_TRIGGERS);
    const categories: Array<{ name: string; sort_order: number; is_active: boolean }> = await dataSource.query(
      `SELECT name, sort_order, is_active FROM event_category ORDER BY sort_order`,
    );
    expect(categories).toEqual([
      { name: 'Live', sort_order: 1, is_active: true },
      { name: 'DJ', sort_order: 2, is_active: true },
      { name: 'ธีมไนท์', sort_order: 3, is_active: true },
      { name: 'ดูบอล', sort_order: 4, is_active: true },
    ]);
    const profiles: Array<{ count: string }> = await dataSource.query(`SELECT count(*) FROM venue_profile`);
    expect(profiles).toEqual([{ count: '1' }]);
  }

  async function existingTables(): Promise<string[]> {
    const rows: Array<{ table_name: string }> = await dataSource.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = ANY($1::text[])
        ORDER BY table_name`,
      [EVENTS_TABLES],
    );
    return rows.map((row) => row.table_name);
  }

  function bookingColumns(): Promise<unknown[]> {
    return dataSource.query(
      `SELECT column_name, data_type, column_default, is_nullable, numeric_precision, numeric_scale
         FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'venue' AND column_name = ANY($1::text[])
        ORDER BY column_name`,
      [BOOKING_COLUMNS],
    );
  }

  function reservationPaymentColumn(): Promise<unknown[]> {
    return dataSource.query(
      `SELECT data_type, is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'payment' AND column_name = 'reservation_payment_id'`,
    );
  }

  async function eventsPermissionCodes(): Promise<string[]> {
    const rows: Array<{ code: string }> = await dataSource.query(
      `SELECT resource || ':' || action AS code FROM permission
        WHERE (resource, action) IN (('event', 'manage'), ('reservation', 'write'))`,
    );
    return rows.map((row) => row.code);
  }

  function paymentRow(id: string): Promise<unknown[]> {
    return dataSource.query(`SELECT id, amount, status, method FROM payment WHERE id = $1`, [id]);
  }

  async function completedCashPayment(): Promise<string> {
    const visitId = await openSeat('C1');
    await priceAt(await placeBeer(visitId), '50.00');
    const partId = (await pay(visitId, 'promptpay')).body.data.parts[0].id as string;
    await request(app.getHttpServer())
      .post(`/api/payments/${partId}/mark-paid`)
      .set(auth())
      .send({ via: 'cash' })
      .expect(200);
    return partId;
  }

  async function openSeat(label: string): Promise<string> {
    const seats: Array<{ id: string }> = await dataSource.query(`SELECT id FROM table_seat WHERE label = $1`, [label]);
    const response = await request(app.getHttpServer())
      .post('/api/visits')
      .set(auth())
      .send({ tableSeatId: seats[0]?.id })
      .expect(201);
    return response.body.data.visit.id as string;
  }

  async function placeBeer(visitId: string): Promise<string> {
    const variants: Array<{ id: string }> = await dataSource.query(
      `SELECT v.id FROM menu_item_variant v
       JOIN menu_item i ON i.id = v.menu_item_id
       WHERE i.name = 'ช้างดราฟต์' AND v.name = 'ปกติ'`,
    );
    const response = await request(app.getHttpServer())
      .post(`/api/visits/${visitId}/orders`)
      .set(auth())
      .send({ items: [{ variantId: variants[0]?.id, quantity: 1 }] })
      .expect(201);
    return response.body.data.id as string;
  }

  async function priceAt(orderId: string, amount: string): Promise<void> {
    await dataSource.query(
      `UPDATE order_item SET unit_price_snapshot = $2
       WHERE ticket_id IN (SELECT id FROM order_ticket WHERE order_id = $1)`,
      [orderId, amount],
    );
  }

  async function pay(visitId: string, method: 'promptpay' | 'cash'): Promise<request.Response> {
    return request(app.getHttpServer())
      .post(`/api/visits/${visitId}/payments`)
      .set(auth())
      .send({ method, mode: 'merge' })
      .expect(201);
  }
});

/** Found through the registry, so a missing or unregistered migration fails on this assertion. */
function registeredMigration(name: string): MigrationInterface {
  const found = migrations.find((migration) => migration.name === name);
  assert(found, `${name} is registered in migrations.ts`);
  return new found();
}
