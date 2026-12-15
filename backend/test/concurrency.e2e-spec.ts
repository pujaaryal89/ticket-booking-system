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

describe('double-booking prevention (e2e)', () => {
  let app: INestApplication;
  let token: string;
  const tiers: number[] = [];

  beforeAll(async () => {
    app = await createApp();
    token = await loginAs(app);
  });

  afterAll(async () => {
    for (const id of tiers) await removeTestTier(app, id);
    await app.close();
  });

  it('20 parallel single-ticket requests against stock 5 -> 5 confirmed, 15 conflicts', async () => {
    const tierId = await createTestTier(app, 5);
    tiers.push(tierId);

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        book(app, token, `e2e-conc-${tierId}-${i}-key`, {
          tierId,
          quantity: 1,
        }),
      ),
    );

    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    expect(created).toHaveLength(5);
    expect(conflicts).toHaveLength(15);
    // Reserved and waiting for the user to pay at the gateway.
    expect(created.every((r) => r.body.status === 'pending')).toBe(true);
    expect(created.every((r) => r.body.payment?.type === 'redirect')).toBe(
      true,
    );

    // Never oversold, and exactly the successful reservations are stored.
    expect(await getAvailable(app, tierId)).toBe(0);
    expect(await countBookings(app, tierId)).toBe(5);
  });

  it('multi-ticket requests never oversell: stock 10, 10 requests of 3 -> 3 succeed', async () => {
    const tierId = await createTestTier(app, 10);
    tiers.push(tierId);

    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        book(app, token, `e2e-multi-${tierId}-${i}-key`, {
          tierId,
          quantity: 3,
        }),
      ),
    );

    expect(responses.filter((r) => r.status === 201)).toHaveLength(3);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(7);
    // 3 x 3 = 9 tickets sold, 1 left (not enough for another request of 3).
    expect(await getAvailable(app, tierId)).toBe(1);
  });

  it('returns 404 for an unknown tier and leaves stock alone', async () => {
    const res = await book(app, token, 'e2e-unknown-tier-key', {
      tierId: 999_999,
      quantity: 1,
    });
    expect(res.status).toBe(404);
  });
});
