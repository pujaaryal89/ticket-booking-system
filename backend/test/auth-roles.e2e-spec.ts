import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
  book,
  createApp,
  createTestTier,
  loginAs,
  removeTestTier,
} from './helpers.js';

describe('authentication and roles (e2e)', () => {
  let app: INestApplication;
  const createdTiers: string[] = [];
  const tiers: number[] = [];
  const createdUsers: string[] = [];

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    const ds = app.get(DataSource);
    for (const name of createdTiers) {
      await ds.query('DELETE FROM tiers WHERE name = $1', [name]);
    }
    for (const id of tiers) await removeTestTier(app, id);
    for (const email of createdUsers) {
      await ds.query('DELETE FROM users WHERE email = $1', [email]);
    }
    await app.close();
  });

  const tierBody = () => ({
    name: `e2e-admin-${Date.now()}`,
    priceCents: 2500,
    available: 10,
  });

  it('the tier list is public', async () => {
    await request(app.getHttpServer()).get('/tiers').expect(200);
  });

  it('rejects requests without a token (401)', async () => {
    await request(app.getHttpServer())
      .post('/tiers')
      .send(tierBody())
      .expect(401);
    await request(app.getHttpServer()).get('/bookings/1').expect(401);
  });

  it('rejects a tampered token (401)', async () => {
    const token = await loginAs(app);
    await request(app.getHttpServer())
      .get('/bookings/1')
      .set('Authorization', `Bearer ${token}x`)
      .expect(401);
  });

  it('rejects a wrong password (401)', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'demo@example.com', password: 'wrong-password' })
      .expect(401);
  });

  it('role "user" cannot create or update tiers (403)', async () => {
    const token = await loginAs(app, 'demo@example.com', 'password123');
    await request(app.getHttpServer())
      .post('/tiers')
      .set('Authorization', `Bearer ${token}`)
      .send(tierBody())
      .expect(403);
    await request(app.getHttpServer())
      .patch('/tiers/1')
      .set('Authorization', `Bearer ${token}`)
      .send({ available: 1 })
      .expect(403);
  });

  it('role "admin" can create and update tiers', async () => {
    const token = await loginAs(app, 'admin@example.com', 'admin12345');
    const body = tierBody();
    createdTiers.push(body.name);

    const created = await request(app.getHttpServer())
      .post('/tiers')
      .set('Authorization', `Bearer ${token}`)
      .send(body)
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/tiers/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ available: 3 })
      .expect(200);
  });

  it("a user cannot read another user's booking (404)", async () => {
    process.env.PAYMENT_FAILURE_RATE = '0';
    const demo = await loginAs(app);
    const admin = await loginAs(app, 'admin@example.com', 'admin12345');
    const tierId = await createTestTier(app, 5);
    tiers.push(tierId);

    const booked = await book(app, demo, `e2e-owner-${tierId}-key`, {
      tierId,
      quantity: 1,
    }).expect(201);

    await request(app.getHttpServer())
      .get(`/bookings/${booked.body.id}`)
      .set('Authorization', `Bearer ${demo}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/bookings/${booked.body.id}`)
      .set('Authorization', `Bearer ${admin}`)
      .expect(404);
  });

  it('GET /bookings pages only your own bookings, newest first', async () => {
    process.env.PAYMENT_FAILURE_RATE = '0';
    // A fresh user, so bookings made by other test files running at the same
    // time cannot shift what lands on page 1 and page 2.
    const email = `e2e-list-${Date.now()}@example.com`;
    createdUsers.push(email);
    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, name: 'E2E list', password: 'password123' })
      .expect(201);
    // Registering creates the account only: no tokens, no cookie.
    expect(registered.body.accessToken).toBeUndefined();
    expect(registered.headers['set-cookie']).toBeUndefined();
    const demo = await loginAs(app, email, 'password123');
    const admin = await loginAs(app, 'admin@example.com', 'admin12345');
    const tierId = await createTestTier(app, 5);
    tiers.push(tierId);

    const first = await book(app, demo, `e2e-list-${tierId}-a`, {
      tierId,
      quantity: 1,
    }).expect(201);
    const second = await book(app, demo, `e2e-list-${tierId}-b`, {
      tierId,
      quantity: 2,
    }).expect(201);

    const list = (token: string, query: string) =>
      request(app.getHttpServer())
        .get(`/bookings${query}`)
        .set('Authorization', `Bearer ${token}`);

    // Page size 1: the newest booking is on page 1, the one before on page 2.
    const page1 = await list(demo, '?page=1&limit=1').expect(200);
    expect(page1.body.items.map((b: { id: number }) => b.id)).toEqual([
      second.body.id,
    ]);
    expect(page1.body).toMatchObject({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
    });

    const page2 = await list(demo, '?page=2&limit=1').expect(200);
    expect(page2.body.items.map((b: { id: number }) => b.id)).toEqual([
      first.body.id,
    ]);

    // Another user never sees them.
    const theirs = await list(admin, '?limit=50').expect(200);
    const adminIds = theirs.body.items.map((b: { id: number }) => b.id);
    expect(adminIds).not.toContain(first.body.id);
    expect(adminIds).not.toContain(second.body.id);

    // Bad paging values are rejected; no token is 401.
    await list(demo, '?page=0').expect(400);
    await list(demo, '?limit=51').expect(400);
    await list(demo, '?page=abc').expect(400);
    await request(app.getHttpServer()).get('/bookings').expect(401);
  });
});
