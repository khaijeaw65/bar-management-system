import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';

// BRIEF-150 AC 16 (P-12): the browser may read Retry-After on a 429 only when CORS exposes it.
describe('CORS exposes Retry-After (e2e)', () => {
  let app: INestApplication;
  const frontendUrl = process.env.FRONTEND_URL;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await app.get(DataSource).runMigrations();
  });

  afterAll(async () => {
    await app.close();
  });

  it('a request from FRONTEND_URL gets Access-Control-Expose-Headers with Retry-After', async () => {
    expect(frontendUrl).toMatch(/^https?:\/\//);
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', String(frontendUrl))
      .expect(200);

    expect(response.headers['access-control-allow-origin']).toBe(frontendUrl);
    const exposed = String(response.headers['access-control-expose-headers'])
      .split(',')
      .map((name) => name.trim().toLowerCase());
    expect(exposed).toContain('retry-after');
  });
});
