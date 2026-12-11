import './set-auth-env.js';
import { Injectable, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { MigrationInterface } from 'typeorm';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import {
  SlipVerifier,
  type SlipVerifyResult,
} from '../src/modules/payment/domain/ports/slip-verifier.port.js';
import { migrations } from '../src/providers/database/migrations.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

@Injectable()
class ScriptedSlipVerifier implements SlipVerifier {
  public next: SlipVerifyResult = { kind: 'unavailable' };
  public calls = 0;

  public async verify(): Promise<SlipVerifyResult> {
    this.calls += 1;
    return this.next;
  }
}

function verified(amount: string, receiverMatch: 'matched' | 'not_matched' | 'unknown' = 'matched', transRef = 'LEDGER-1305'): SlipVerifyResult {
  return { kind: 'verified', transRef, amount, receiverMatch };
}

type LedgerRow = { owner_type: string; owner_id: string };

describe('Slip ledger used_slip (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let accessToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SlipVerifier)
      .useClass(ScriptedSlipVerifier)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await app.listen(0, '127.0.0.1');
    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
    await app.get(RedisService).client.flushdb();
  });

  afterAll(async () => {
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    const staffId = await insertStaff(dataSource, 'แคชเชียร์');
    accessToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    await dataSource.query(`UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'`);
    const slips = verifier();
    slips.calls = 0;
    slips.next = { kind: 'unavailable' };
  });

  it('AC 1: creates used_slip exactly as schema.sql — columns, primary key, owner_type CHECK, no trigger', async () => {
    const columns = await dataSource.query(
      `SELECT column_name, data_type, character_maximum_length, is_nullable, column_default
       FROM information_schema.columns WHERE table_name = 'used_slip' ORDER BY ordinal_position`,
    );
    expect(columns).toEqual([
      { column_name: 'slip_trans_ref', data_type: 'character varying', character_maximum_length: 100, is_nullable: 'NO', column_default: null },
      { column_name: 'owner_type', data_type: 'character varying', character_maximum_length: 30, is_nullable: 'NO', column_default: null },
      { column_name: 'owner_id', data_type: 'uuid', character_maximum_length: null, is_nullable: 'NO', column_default: null },
      { column_name: 'used_at', data_type: 'timestamp with time zone', character_maximum_length: null, is_nullable: 'NO', column_default: 'now()' },
    ]);

    const keys = await dataSource.query(
      `SELECT conname FROM pg_constraint WHERE conrelid = 'used_slip'::regclass AND contype = 'p'`,
    );
    expect(keys).toEqual([{ conname: 'used_slip_pkey' }]);

    const owners = ['payment', 'reservation_payment', 'ticket_hold'];
    for (const [index, owner] of owners.entries()) {
      await dataSource.query(
        `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ($1, $2, uuid_generate_v4())`,
        [`LEDGER-CHK-${index + 1}`, owner],
      );
    }
    await expect(
      dataSource.query(
        `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ('LEDGER-CHK-4', 'bill', uuid_generate_v4())`,
      ),
    ).rejects.toMatchObject({ driverError: { code: '23514' } });

    const triggers = await dataSource.query(
      `SELECT tgname FROM pg_trigger WHERE tgrelid = 'used_slip'::regclass AND NOT tgisinternal`,
    );
    expect(triggers).toEqual([]);
  });

  it('AC 2: down drops used_slip; up back-fills one row per slip payment, paid_at or created_at, no cash bill', async () => {
    const slipBill = await pendingBill('T1', '120.00');
    verifier().next = verified('120.00', 'matched', 'LEDGER-OLD');
    expect((await verify(slipBill, { payload: 'QR-OLD' })).status).toBe(200);

    const refundedBill = await pendingBill('T2', '80.00');
    verifier().next = verified('80.00', 'matched', 'LEDGER-OLD2');
    expect((await verify(refundedBill, { payload: 'QR-OLD2' })).status).toBe(200);
    await dataSource.query(`UPDATE payment SET status = 'refunded', paid_at = NULL WHERE id = $1`, [refundedBill]);

    const cashBill = await pendingBill('T3', '50.00');
    await request(app.getHttpServer())
      .post(`/api/payments/${cashBill}/mark-paid`)
      .set(auth())
      .send({ via: 'cash' })
      .expect(200);

    const m = registeredMigration('SlipLedger1763800000000');
    const runner = dataSource.createQueryRunner();
    try {
      await m.down(runner);
      const gone: Array<{ regclass: string | null }> = await dataSource.query(
        `SELECT to_regclass('used_slip') AS regclass`,
      );
      expect(gone).toEqual([{ regclass: null }]);
    } finally {
      await m.up(runner);
      await runner.release();
    }

    const times = await paymentTimes([slipBill, refundedBill]);
    const rows: Array<{ slip_trans_ref: string; owner_type: string; owner_id: string; used_at: Date }> =
      await dataSource.query(
        `SELECT slip_trans_ref, owner_type, owner_id, used_at FROM used_slip ORDER BY slip_trans_ref`,
      );
    expect(rows).toEqual([
      { slip_trans_ref: 'LEDGER-OLD', owner_type: 'payment', owner_id: slipBill, used_at: times.get(slipBill)?.paid_at },
      { slip_trans_ref: 'LEDGER-OLD2', owner_type: 'payment', owner_id: refundedBill, used_at: times.get(refundedBill)?.created_at },
    ]);
    expect(times.get(slipBill)?.paid_at).toBeInstanceOf(Date);
    expect(rows.map((row) => row.owner_id)).not.toContain(cashBill);
  });

  it('AC 3: a matched slip completes the bill and spends its reference once; a rescan is refused', async () => {
    const id = await pendingBill('T1', '1305.00');
    verifier().next = verified('1305.00', 'matched', 'LEDGER-ONE');
    const paid = await verify(id, { payload: 'QR-ONE' });
    expect(paid.status).toBe(200);
    expect(await statusOf(id)).toBe('completed');
    expect(await ledger('LEDGER-ONE')).toEqual([{ owner_type: 'payment', owner_id: id }]);

    const again = await verify(id, { payload: 'QR-ONE' });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('INVALID_STATE_TRANSITION');
    expect(await ledger('LEDGER-ONE')).toHaveLength(1);
  });

  it('AC 4: a reference already spent by another owner is SLIP_ALREADY_USED, data null, and the ledger row is kept', async () => {
    await requireLedger();
    await dataSource.query(
      `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ('LEDGER-TAKEN', 'ticket_hold', uuid_generate_v4())`,
    );
    const id = await pendingBill('T1', '90.00');
    verifier().next = verified('90.00', 'matched', 'LEDGER-TAKEN');
    const response = await verify(id, { payload: 'QR-TAKEN' });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('SLIP_ALREADY_USED');
    expect(response.body.data).toBeNull();
    expect(await statusOf(id)).toBe('pending');
    const rows = await rejects(id);
    expect(rows).toHaveLength(1);
    expect(String(rows[0]?.fields)).toContain('LEDGER-TAKEN');
    const kept = await ledger('LEDGER-TAKEN');
    expect(kept).toHaveLength(1);
    expect(kept[0]?.owner_type).toBe('ticket_hold');
  });

  it('AC 5: two bills scanned with one slip at once — one wins, the ledger row is the winner’s', async () => {
    await requireLedger();
    const left = await pendingBill('T1', '90.00');
    const right = await pendingBill('T2', '90.00');
    verifier().next = verified('90.00', 'matched', 'LEDGER-RACE');
    const [one, two] = await Promise.all([
      verify(left, { payload: 'QR-RACE' }),
      verify(right, { payload: 'QR-RACE' }),
    ]);
    const statuses = [one.status, two.status].sort();
    expect(statuses).toEqual([200, 409]);
    expect([one, two].find((item) => item.status === 409)?.body.code).toBe('SLIP_ALREADY_USED');
    const completed: string[] = [];
    for (const id of [left, right]) {
      if ((await statusOf(id)) === 'completed') completed.push(id);
    }
    expect(completed).toHaveLength(1);
    expect(await ledger('LEDGER-RACE')).toEqual([{ owner_type: 'payment', owner_id: completed[0] }]);
  });

  it('AC 6: a slip refused by a bill check is not spent and can still pay another bill', async () => {
    await requireLedger();
    const billA = await pendingBill('T1', '100.00');
    verifier().next = verified('50.00', 'matched', 'LEDGER-SHORT');
    const short = await verify(billA, { payload: 'QR-SHORT' });
    expect(short.status).toBe(422);
    expect(short.body.code).toBe('SLIP_AMOUNT_SHORT');
    expect(await ledger('LEDGER-SHORT')).toHaveLength(0);

    const billB = await pendingBill('T2', '50.00');
    const paid = await verify(billB, { payload: 'QR-SHORT' });
    expect(paid.status).toBe(200);
    expect(await ledger('LEDGER-SHORT')).toEqual([{ owner_type: 'payment', owner_id: billB }]);
  });

  function verifier(): ScriptedSlipVerifier {
    return app.get(SlipVerifier);
  }

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }

  /** Fails on an assertion, not on a missing relation, while used_slip does not exist. */
  async function requireLedger(): Promise<void> {
    const found: Array<{ regclass: string | null }> = await dataSource.query(
      `SELECT to_regclass('used_slip') AS regclass`,
    );
    assert(found[0]?.regclass === 'used_slip', 'used_slip exists');
  }

  async function ledger(transRef: string): Promise<LedgerRow[]> {
    await requireLedger();
    return dataSource.query(
      `SELECT owner_type, owner_id FROM used_slip WHERE slip_trans_ref = $1`,
      [transRef],
    );
  }

  async function paymentTimes(ids: string[]): Promise<Map<string, { paid_at: Date | null; created_at: Date }>> {
    const rows: Array<{ id: string; paid_at: Date | null; created_at: Date }> = await dataSource.query(
      `SELECT id, paid_at, created_at FROM payment WHERE id = ANY($1::uuid[])`,
      [ids],
    );
    return new Map(rows.map((row) => [row.id, { paid_at: row.paid_at, created_at: row.created_at }]));
  }

  async function rejects(paymentId: string): Promise<Array<{ action: string; fields: string }>> {
    return dataSource.query(
      `SELECT action, changed_fields::text AS fields FROM audit_log
       WHERE entity = 'payment' AND entity_id = $1 AND action = 'REJECT'`,
      [paymentId],
    );
  }

  async function statusOf(paymentId: string): Promise<string> {
    const response = await request(app.getHttpServer()).get(`/api/payments/${paymentId}`).set(auth()).expect(200);
    return response.body.data.status as string;
  }

  async function pendingBill(label: string, amount: string): Promise<string> {
    const visitId = await openSeat(label);
    await priceAt(await placeBeer(visitId), amount);
    return (await pay(visitId, 'promptpay')).body.data.parts[0].id as string;
  }

  async function verify(id: string, body: Record<string, unknown>): Promise<request.Response> {
    return request(app.getHttpServer()).post(`/api/payments/${id}/verify-slip`).set(auth()).send(body);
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
