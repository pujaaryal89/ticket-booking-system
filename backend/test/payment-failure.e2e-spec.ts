import { INestApplication } from '@nestjs/common';
import {
  book,
  countBookings,
  createApp,
  createTestTier,
  getAvailable,
  loginAs,
  removeTestTier,
} from './helpers.js';

// Every simulated payment is declined.
process.env.PAYMENT_FAILURE_RATE = '1';

describe('payment failure (e2e)', () => {
  let app: INestApplication;
  let token: string;
  let tierId: number;

  beforeAll(async () => {
    app = await createApp();
    token = await loginAs(app);
    tierId = await createTestTier(app, 10);
  });

  afterAll(async () => {
    await removeTestTier(app, tierId);
    await app.close();
  });

  it('returns a failed booking and gives the stock back', async () => {
    const res = await book(app, token, `e2e-payfail-${tierId}-1`, {
      tierId,
      quantity: 4,
    });

    // A declined payment is a result, not an error: 201 with status "failed".
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('failed');
    expect(res.body.paymentReference).toBeNull();

    expect(await getAvailable(app, tierId)).toBe(10); // fully released
    expect(await countBookings(app, tierId, 'failed')).toBe(1);
  });

  it('releases stock exactly once even when failures run in parallel', async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        book(app, token, `e2e-payfail-${tierId}-par-${i}`, {
          tierId,
          quantity: 2,
        }),
      ),
    );

    expect(responses.every((r) => r.body.status === 'failed')).toBe(true);
    expect(await getAvailable(app, tierId)).toBe(10); // not 10 + extra
  });
});
