import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';

interface SupplierResponse {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  lineId: string | null;
  creditDays: number;
  note: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const CHAROENPHOL_BODY = {
  name: '  เจริญผล ลิคเคอร์ ',
  contactName: 'เอ็ม',
  phone: null,
  lineId: '@charoenphol-sales',
  creditDays: 30,
  note: null,
};

describe('Purchasing suppliers API (e2e, BRIEF-091 AC 3-5, 7, 13)', () => {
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
    await resetState();
    await app.close();
  });

  beforeEach(async () => {
    await resetState();
    await app.get(RedisService).client.flushdb();
    const ownerId = await insertStaff(dataSource, 'Beam');
    accessToken = (await staffSession(app, ownerId)).accessToken;
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);
  });

  it('AC 3: creates a supplier with trimmed name, creditDays, isActive true, and null optional fields', async () => {
    const response = await postSupplier(CHAROENPHOL_BODY);
    expect(response.status).toBe(201);
    const created = response.body.data as SupplierResponse;
    expect(created).toMatchObject({
      name: 'เจริญผล ลิคเคอร์',
      contactName: 'เอ็ม',
      phone: null,
      lineId: '@charoenphol-sales',
      creditDays: 30,
      note: null,
      isActive: true,
    });
    expect(created.id).toBeTypeOf('string');
    expect(created.createdAt).toBeTypeOf('string');
    expect(created.updatedAt).toBeTypeOf('string');
  });

  it('AC 4: refuses active name collisions ignoring case and spaces; allows reusing an archived supplier name', async () => {
    await requireSupplierTable();
    const active = await createSupplier(CHAROENPHOL_BODY);
    await insertArchivedSupplier('ช้างทอง');

    const duplicateCreate = await postSupplier({ ...CHAROENPHOL_BODY, name: ' เจริญผล ลิคเคอร์' });
    expect(duplicateCreate.status).toBe(409);
    expect(duplicateCreate.body.code).toBe('SUPPLIER_NAME_TAKEN');

    const other = await createSupplier({ ...CHAROENPHOL_BODY, name: 'ร้านสำรอง' });
    const duplicateRename = await patchSupplier(other.id, {
      name: ' เจริญผล ลิคเคอร์',
      contactName: other.contactName,
      phone: other.phone,
      lineId: other.lineId,
      creditDays: other.creditDays,
      note: other.note,
    });
    expect(duplicateRename.status).toBe(409);
    expect(duplicateRename.body.code).toBe('SUPPLIER_NAME_TAKEN');

    const reused = await postSupplier({ ...CHAROENPHOL_BODY, name: 'ช้างทอง' });
    expect(reused.status).toBe(201);
    expect((reused.body.data as SupplierResponse).id).not.toBe(active.id);
  });

  it('AC 5: lists active suppliers by name, updates whole form with newer updatedAt, archives idempotently, and 404s unknown ids', async () => {
    await requireSupplierTable();
    const b = await createSupplier({ ...CHAROENPHOL_BODY, name: 'ข' });
    const a = await createSupplier({ ...CHAROENPHOL_BODY, name: 'ก' });
    await insertArchivedSupplier('ค');

    const list1 = await request(app.getHttpServer()).get('/api/purchasing/suppliers').set(auth());
    expect(list1.status).toBe(200);
    expect((list1.body.data as SupplierResponse[]).map((s) => s.name)).toEqual(['ก', 'ข']);

    const patched = await patchSupplier(a.id, {
      name: 'ก',
      contactName: 'เอ็ม',
      phone: null,
      lineId: '@charoenphol-sales',
      creditDays: 7,
      note: null,
    });
    expect(patched.status).toBe(200);
    const updated = patched.body.data as SupplierResponse;
    expect(updated.creditDays).toBe(7);
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(new Date(updated.createdAt).getTime());

    const archived1 = await archiveSupplier(a.id);
    expect(archived1.status).toBe(200);
    expect((archived1.body.data as SupplierResponse).isActive).toBe(false);

    const archived2 = await archiveSupplier(a.id);
    expect(archived2.status).toBe(200);
    expect(archived2.body.data).toEqual(archived1.body.data);

    const list2 = await request(app.getHttpServer()).get('/api/purchasing/suppliers').set(auth());
    expect(list2.status).toBe(200);
    expect((list2.body.data as SupplierResponse[]).map((s) => s.id)).toEqual([b.id]);

    const missingPatch = await patchSupplier(UNKNOWN, CHAROENPHOL_BODY);
    expect(missingPatch.status).toBe(404);
    expect(missingPatch.body.code).toBe('NOT_FOUND');

    const missingArchive = await archiveSupplier(UNKNOWN);
    expect(missingArchive.status).toBe(404);
    expect(missingArchive.body.code).toBe('NOT_FOUND');
  });

  it('AC 7 (cases 1-2): rejects empty trimmed name and invalid creditDays on POST and PATCH without writing', async () => {
    const existing = await createSupplier(CHAROENPHOL_BODY);
    const beforeCount = await supplierRowCount();

    const invalidCases: Array<[string, Record<string, unknown>]> = [
      ['1 empty string name', { ...CHAROENPHOL_BODY, name: '' }],
      ['1 whitespace name', { ...CHAROENPHOL_BODY, name: '   ' }],
      ['2 negative creditDays', { ...CHAROENPHOL_BODY, creditDays: -1 }],
      ['2 decimal creditDays', { ...CHAROENPHOL_BODY, creditDays: 1.5 }],
      ['2 creditDays over 365', { ...CHAROENPHOL_BODY, creditDays: 366 }],
    ];

    for (const [label, body] of invalidCases) {
      const postRes = await postSupplier(body);
      expect(postRes.status, `POST ${label}`).toBe(400);
      expect(postRes.body.code, `POST ${label}`).toBe('VALIDATION_ERROR');

      const patchRes = await patchSupplier(existing.id, body);
      expect(patchRes.status, `PATCH ${label}`).toBe(400);
      expect(patchRes.body.code, `PATCH ${label}`).toBe('VALIDATION_ERROR');
    }

    expect(await supplierRowCount()).toBe(beforeCount);
    const listAfter = await request(app.getHttpServer()).get('/api/purchasing/suppliers').set(auth()).expect(200);
    expect(listAfter.body.data).toEqual([existing]);
  });

  it('AC 13 (suppliers): forbids Staff on all 4 routes and returns 404 for Owner on unknown or non-uuid ids', async () => {
    const staffId = await insertStaff(dataSource, 'Staff', 'พนักงาน');
    const staffToken = (await staffSession(app, staffId)).accessToken;
    const staffAuth = { Authorization: `Bearer ${staffToken}` };

    const staffRequests = [
      request(app.getHttpServer()).get('/api/purchasing/suppliers').set(staffAuth),
      request(app.getHttpServer()).post('/api/purchasing/suppliers').set(staffAuth).send(CHAROENPHOL_BODY),
      request(app.getHttpServer()).patch(`/api/purchasing/suppliers/${UNKNOWN}`).set(staffAuth).send(CHAROENPHOL_BODY),
      request(app.getHttpServer()).post(`/api/purchasing/suppliers/${UNKNOWN}/archive`).set(staffAuth),
    ];

    for (const res of await Promise.all(staffRequests)) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }

    for (const id of [UNKNOWN, 'abc']) {
      const patchRes = await patchSupplier(id, CHAROENPHOL_BODY);
      expect(patchRes.status).toBe(404);
      expect(patchRes.body.code).toBe('NOT_FOUND');

      const archiveRes = await archiveSupplier(id);
      expect(archiveRes.status).toBe(404);
      expect(archiveRes.body.code).toBe('NOT_FOUND');
    }
  });

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }

  function postSupplier(body: Record<string, unknown>): request.Test {
    return request(app.getHttpServer()).post('/api/purchasing/suppliers').set(auth()).send(body);
  }

  function patchSupplier(id: string, body: Record<string, unknown>): request.Test {
    return request(app.getHttpServer()).patch(`/api/purchasing/suppliers/${id}`).set(auth()).send(body);
  }

  function archiveSupplier(id: string): request.Test {
    return request(app.getHttpServer()).post(`/api/purchasing/suppliers/${id}/archive`).set(auth());
  }

  async function createSupplier(body: Record<string, unknown>): Promise<SupplierResponse> {
    const res = await postSupplier(body);
    expect(res.status).toBe(201);
    return res.body.data as SupplierResponse;
  }

  async function requireSupplierTable(): Promise<void> {
    const rows: Array<{ reg: string | null }> = await dataSource.query(`SELECT to_regclass('supplier') AS reg`);
    assert(rows[0]?.reg === 'supplier', 'supplier table exists');
  }

  async function insertArchivedSupplier(name: string): Promise<string> {
    await requireSupplierTable();
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO supplier (name, is_active) VALUES ($1, FALSE) RETURNING id`,
      [name],
    );
    const id = rows[0]?.id;
    assert(id, 'archived supplier inserted');
    return id;
  }

  async function supplierRowCount(): Promise<number> {
    await requireSupplierTable();
    const [row]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM supplier`);
    return Number(row?.n);
  }

  async function resetState(): Promise<void> {
    for (const table of ['stock_receipt_line', 'stock_receipt', 'purchase_order_line', 'purchase_order']) {
      const [found]: Array<{ reg: string | null }> = await dataSource.query(`SELECT to_regclass($1) AS reg`, [table]);
      if (found?.reg) await dataSource.query(`DELETE FROM ${table}`);
    }
    await clearStaffAndVenue(dataSource);
    const [supplierTable]: Array<{ reg: string | null }> = await dataSource.query(
      `SELECT to_regclass('supplier') AS reg`,
    );
    if (supplierTable?.reg) await dataSource.query(`DELETE FROM supplier`);
  }
});
