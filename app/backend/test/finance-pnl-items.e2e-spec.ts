import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import {
  buildCatalog,
  buildNovember,
  insertMenuItem,
  insertVariant,
  placeLine,
  type Catalog,
} from './finance-pnl-fixtures.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

describe('Finance P&L items API (e2e, BRIEF-131 AC 7)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let catalog: Catalog;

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
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);
    const ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    ownerToken = (await staffSession(app, ownerId)).accessToken;
    catalog = await buildCatalog(dataSource);
  });

  it('AC 7: each sold item with its cost and margin, best profit first, no recipe last', async () => {
    await buildNovember(dataSource, catalog);
    const water = await extraItem('น้ำเปล่า', '0.00', 80);
    const welcomeShot = await extraItem('ช็อตต้อนรับ', '10.00', null);

    const response = await request(app.getHttpServer())
      .get('/api/pnl/items?period=month&date=2026-11-15')
      .set({ Authorization: `Bearer ${ownerToken}` });

    expect(response.status).toBe(200);
    // The comped Gimlet and the bottle-opening charge are not listed; a two-ingredient line counts its quantity once.
    expect(response.body.data).toEqual([
      {
        menuItemId: catalog.highballItem,
        name: 'ไฮบอล',
        quantity: 4,
        revenue: '740.00',
        cost: '174.00',
        profit: '566.00',
        marginPct: '76.5',
        costPerUnit: '43.50',
        hasRecipe: true,
      },
      {
        menuItemId: water,
        name: 'น้ำเปล่า',
        quantity: 1,
        revenue: '0.00',
        cost: '8.00',
        profit: '-8.00',
        marginPct: null,
        costPerUnit: '8.00',
        hasRecipe: true,
      },
      {
        menuItemId: welcomeShot,
        name: 'ช็อตต้อนรับ',
        quantity: 1,
        revenue: '10.00',
        cost: '46.00',
        profit: '-36.00',
        marginPct: '-360.0',
        costPerUnit: '46.00',
        hasRecipe: true,
      },
      {
        menuItemId: catalog.nutsItem,
        name: 'ถั่วทอด',
        quantity: 3,
        revenue: '240.00',
        cost: null,
        profit: null,
        marginPct: null,
        costPerUnit: null,
        hasRecipe: false,
      },
    ]);
  });

  /** A menu item sold once on 10 November; `sodaOnlyMl` null = the highball recipe (cost 46.00). */
  async function extraItem(name: string, price: string, sodaOnlyMl: number | null): Promise<string> {
    const itemId = await insertMenuItem(dataSource, catalog.categoryId, name);
    const recipe =
      sodaOnlyMl === null ? catalog.highball.recipe : [{ itemId: catalog.soda, quantity: sodaOnlyMl, cost: '0.1000' }];
    const variant = await insertVariant(dataSource, itemId, 'แก้ว', recipe);
    await placeLine(dataSource, catalog, { variant, day: '2026-11-10', price });
    return itemId;
  }
});
