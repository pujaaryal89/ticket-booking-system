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

process.env.PAYMENT_FAILURE_RATE = '0';

describe('idempotency (e2e)', () => {
  let app: INestApplication;
  let token: string;
  let tierId: number;

  beforeAll(async () => {
    app = await createApp();
    token = await loginAs(app);
    tierId = await createTestTier(app, 20);
  });

  afterAll(async () => {
    await removeTestTier(app, tierId);
    await app.close();
  });

  it('5 parallel requests with the same key -> one booking, one stock decrement', async () => {
    const key = `e2e-idem-parallel-${tierId}`;
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        book(app, token, key, { tierId, quantity: 2 }),
      ),
    );

    // Whichever request lost the race returns the winner's booking.
    expect(responses.every((r) => r.status === 201)).toBe(true);
    const ids = new Set(responses.map((r) => r.body.id));
    expect(ids.size).toBe(1);

    expect(await countBookings(app, tierId)).toBe(1);
    expect(await getAvailable(app, tierId)).toBe(18); // 20 - 2, once
  });

  it('a later retry with the same key returns the original booking', async () => {
    const key = `e2e-idem-retry-${tierId}`;
    const first = await book(app, token, key, { tierId, quantity: 1 });
    const again = await book(app, token, key, { tierId, quantity: 1 });

    expect(again.status).toBe(201);
    expect(again.body.id).toBe(first.body.id);
    expect(await getAvailable(app, tierId)).toBe(17); // 18 - 1, once
  });

  it('the same key with a different request is rejected (422)', async () => {
    const key = `e2e-idem-mismatch-${tierId}`;
    await book(app, token, key, { tierId, quantity: 1 }).expect(201);
    const res = await book(app, token, key, { tierId, quantity: 4 });

    expect(res.status).toBe(422);
    expect(await getAvailable(app, tierId)).toBe(16); // only the first applied
  });

  it('requires an Idempotency-Key header (400)', async () => {
    const res = await book(app, token, 'short', { tierId, quantity: 1 });
    expect(res.status).toBe(400);
  });
});
