import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter.js';
import { Tier } from '../src/modules/tiers/entities/tier.entity.js';
import { EsewaGateway } from '../src/modules/bookings/payments/esewa.gateway.js';
import { KhaltiGateway } from '../src/modules/bookings/payments/khalti.gateway.js';
import {
  GatewayError,
  type InitiatedPayment,
  type PaymentGateway,
  type PaymentRequest,
  type VerifyResult,
} from '../src/modules/bookings/payments/payment-gateway.js';

/**
 * Stands in for eSewa and Khalti so tests never call the real sandboxes.
 * Set `initiateFails` or `verifyAs` to choose what the "gateway" answers.
 */
export class FakeGateway implements PaymentGateway {
  initiateFails = false;
  verifyAs: 'paid' | 'failed' | 'pending' | 'wrong-amount' = 'pending';
  verifyCalls = 0;

  initiate(req: PaymentRequest): Promise<InitiatedPayment> {
    if (this.initiateFails) {
      return Promise.reject(new GatewayError('fake gateway is down'));
    }
    const txnId = `fake-${req.bookingId}-${Math.random().toString(36).slice(2)}`;
    return Promise.resolve({ txnId, paymentUrl: `https://pay.test/${txnId}` });
  }

  instructions(txn: InitiatedPayment) {
    return { type: 'redirect' as const, url: txn.paymentUrl ?? '' };
  }

  async verify(txnId: string, amountPaisa: number): Promise<VerifyResult> {
    this.verifyCalls += 1;
    await new Promise((r) => setTimeout(r, 20));
    switch (this.verifyAs) {
      case 'paid':
        return { status: 'paid', reference: `REF-${txnId}`, amountPaisa };
      case 'wrong-amount':
        return { status: 'paid', reference: `REF-${txnId}`, amountPaisa: 1 };
      case 'failed':
        return { status: 'failed', reason: 'fake decline' };
      default:
        return { status: 'pending' };
    }
  }
}

/** The real app with the same pipe and filter as main.ts. */
export async function createApp(
  gateway: FakeGateway = new FakeGateway(),
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(EsewaGateway)
    .useValue(gateway)
    .overrideProvider(KhaltiGateway)
    .useValue(gateway)
    .compile();
  const app = moduleRef.createNestApplication();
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

/** The gateway's id for a booking, as a callback would carry it. */
export async function gatewayTxnId(
  app: INestApplication,
  bookingId: number,
): Promise<string> {
  const rows: Array<{ gateway_txn_id: string }> = await app
    .get(DataSource)
    .query('SELECT gateway_txn_id FROM bookings WHERE id = $1', [bookingId]);
  return rows[0].gateway_txn_id;
}

/** What Khalti does after payment: send the browser to our return URL. */
export function khaltiReturn(app: INestApplication, pidx: string) {
  return request(app.getHttpServer())
    .get('/payments/khalti/return')
    .query({ pidx, status: 'Completed' }); // status is ignored: we verify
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
