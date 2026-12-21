import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter.js';
import { Tier } from '../src/modules/tiers/entities/tier.entity.js';
import cookieParser from 'cookie-parser';

/** The real app with the same middleware, pipe and filter as main.ts. */
export async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication();
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  return app;
}

/** Logs in a seeded account and returns its bearer token. */
export async function loginAs(
  app: INestApplication,
  email = 'demo@example.com',
  password = 'password123',
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password })
    .expect(200);
  return res.body.accessToken as string;
}

/**
 * Every test creates its own tier, so tests never depend on (or disturb) the
 * seeded stock and can run in parallel with each other.
 */
export async function createTestTier(
  app: INestApplication,
  available: number,
  priceCents = 1000,
): Promise<number> {
  const tier = await app
    .get(DataSource)
    .getRepository(Tier)
    .save({
      name: `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      priceCents,
      available,
    });
  return tier.id;
}

export async function getAvailable(
  app: INestApplication,
  tierId: number,
): Promise<number> {
  const rows: Array<{ available: number }> = await app
    .get(DataSource)
    .query('SELECT available FROM tiers WHERE id = $1', [tierId]);
  return rows[0].available;
}

export async function countBookings(
  app: INestApplication,
  tierId: number,
  status?: string,
): Promise<number> {
  const rows: Array<{ n: string }> = await app.get(DataSource).query(
    `SELECT count(*) AS n FROM bookings
        WHERE tier_id = $1 AND ($2::text IS NULL OR status::text = $2)`,
    [tierId, status ?? null],
  );
  return Number(rows[0].n);
}

export async function removeTestTier(
  app: INestApplication,
  tierId: number,
): Promise<void> {
  const ds = app.get(DataSource);
  await ds.query('DELETE FROM bookings WHERE tier_id = $1', [tierId]);
  await ds.query('DELETE FROM tiers WHERE id = $1', [tierId]);
}

export function book(
  app: INestApplication,
  token: string,
  key: string,
  body: { tierId: number; quantity: number; paymentMethod?: string },
) {
  return request(app.getHttpServer())
    .post('/bookings')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', key)
    .send({ paymentMethod: 'esewa', ...body });
}
