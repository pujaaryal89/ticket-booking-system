import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { BookingCleanupJob } from '../src/modules/bookings/booking-cleanup.job.js';
import {
  book,
  countBookings,
  createApp,
  createTestTier,
  FakeGateway,
  gatewayTxnId,
  getAvailable,
  khaltiReturn,
  loginAs,
  removeTestTier,
} from './helpers.js';
import { DataSource } from 'typeorm';

describe('payment (e2e)', () => {
  let app: INestApplication;
  let token: string;
  let tierId: number;
  const gateway = new FakeGateway();
  let n = 0;

  beforeAll(async () => {
    app = await createApp(gateway);
    token = await loginAs(app);
    tierId = await createTestTier(app, 10, 1500);
  });

  beforeEach(() => {
    gateway.initiateFails = false;
    gateway.verifyAs = 'pending';
  });

  afterAll(async () => {
    await removeTestTier(app, tierId);
    await app.close();
  });

  async function reserve(quantity: number) {
    n += 1;
    const res = await book(app, token, `e2e-pay-${tierId}-${n}`, {
      tierId,
      quantity,
      paymentMethod: 'khalti',
    }).expect(201);
    return res.body as { id: number; status: string };
  }

  it('reserves stock and returns gateway instructions while pending', async () => {
    const before = await getAvailable(app, tierId);
    const res = await book(app, token, `e2e-pay-${tierId}-start`, {
      tierId,
      quantity: 2,
    });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('pending');
    expect(res.body.payment).toMatchObject({ type: 'redirect' });
    expect(await getAvailable(app, tierId)).toBe(before - 2);
  });

  it('a gateway that cannot start the payment fails the booking and releases stock', async () => {
    gateway.initiateFails = true;
    const before = await getAvailable(app, tierId);
    const res = await book(app, token, `e2e-pay-${tierId}-down`, {
      tierId,
      quantity: 3,
    });

    // A failed payment is a result, not an error: 201 with status "failed".
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('failed');
    expect(res.body.payment).toBeNull();
    expect(await getAvailable(app, tierId)).toBe(before);
  });

  it('a paid callback confirms the booking and redirects to the app', async () => {
    const booking = await reserve(1);
    gateway.verifyAs = 'paid';

    const res = await khaltiReturn(app, await gatewayTxnId(app, booking.id));
    expect(res.status).toBe(302);
    expect(res.headers.location).toMatch(`#/payment/${booking.id}`);

    const after = await request(app.getHttpServer())
      .get(`/bookings/${booking.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(after.body.status).toBe('confirmed');
    expect(after.body.paymentReference).toMatch(/^REF-/);
    expect(after.body.payment).toBeNull();
  });

  it('a declined callback fails the booking and gives the stock back', async () => {
    const before = await getAvailable(app, tierId);
    const booking = await reserve(2);
    gateway.verifyAs = 'failed';

    await khaltiReturn(app, await gatewayTxnId(app, booking.id)).expect(302);
    expect(await getAvailable(app, tierId)).toBe(before);
  });

  it('a payment for the wrong amount is not accepted', async () => {
    const before = await getAvailable(app, tierId);
    const booking = await reserve(1);
    gateway.verifyAs = 'wrong-amount';

    await khaltiReturn(app, await gatewayTxnId(app, booking.id)).expect(302);
    expect(await getAvailable(app, tierId)).toBe(before);
    expect(await countBookings(app, tierId, 'confirmed')).toBe(1); // earlier test only
  });

  it('repeated callbacks release stock exactly once', async () => {
    const before = await getAvailable(app, tierId);
    const booking = await reserve(2);
    const pidx = await gatewayTxnId(app, booking.id);
    gateway.verifyAs = 'failed';

    await Promise.all(Array.from({ length: 5 }, () => khaltiReturn(app, pidx)));
    expect(await getAvailable(app, tierId)).toBe(before); // not before + extra
  });

  it('polling never fails a booking: the user may still be paying', async () => {
    const booking = await reserve(1);
    gateway.verifyAs = 'failed';

    const res = await request(app.getHttpServer())
      .get(`/bookings/${booking.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body.status).toBe('pending');
  });

  it('an unknown payment id redirects to the error page', async () => {
    const res = await khaltiReturn(app, 'no-such-pidx').expect(302);
    expect(res.headers.location).toMatch('#/payment/error');
  });

  it('the cleanup job confirms a late payment and expires an abandoned one', async () => {
    const paid = await reserve(1);
    const abandoned = await reserve(1);
    const before = await getAvailable(app, tierId);
    // Make both look 20 minutes old.
    await app
      .get(DataSource)
      .query(
        `UPDATE bookings SET created_at = now() - interval '20 minutes' WHERE id = ANY($1)`,
        [[paid.id, abandoned.id]],
      );

    const job = app.get(BookingCleanupJob);
    const realVerify = gateway.verify.bind(gateway);
    gateway.verify = (txnId, amount) =>
      txnId.startsWith(`fake-${paid.id}-`)
        ? Promise.resolve({
            status: 'paid',
            reference: 'LATE',
            amountPaisa: amount,
          })
        : Promise.resolve({ status: 'failed', reason: 'abandoned' });
    try {
      await job.expireStaleBookings();
    } finally {
      gateway.verify = realVerify;
    }

    const rows: Array<{ id: number; status: string }> = await app
      .get(DataSource)
      .query('SELECT id, status FROM bookings WHERE id = ANY($1)', [
        [paid.id, abandoned.id],
      ]);
    const status = Object.fromEntries(rows.map((r) => [r.id, r.status]));
    expect(status[paid.id]).toBe('confirmed');
    expect(status[abandoned.id]).toBe('expired');
    expect(await getAvailable(app, tierId)).toBe(before + 1);
  });
});
