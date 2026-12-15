import { useCallback, useEffect, useRef, useState } from 'react';
import { createBooking, fetchBooking } from '../api/bookings.api';
import type { Booking, CreateBookingRequest } from '../types';
import { startPayment } from '../utils/startPayment';

export function useCreateBooking() {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // One key per checkout attempt. It survives retries of the same attempt and
  // is replaced only once the server has answered (success or business error),
  // so a double click or a retry after a timeout cannot book twice.
  const keyRef = useRef<string>(crypto.randomUUID());

  // Back from the gateway, the booking can still be `pending` for a moment
  // (the gateway has not finished). Poll; the server re-checks the gateway.
  const pendingId = booking?.status === 'pending' ? booking.id : null;
  useEffect(() => {
    if (pendingId === null) return;
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      try {
        const latest = await fetchBooking(pendingId);
        if (latest.status !== 'pending' || tries >= 20) {
          clearInterval(timer);
          setBooking(latest);
        }
      } catch {
        clearInterval(timer); // give up quietly; the user can reload
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [pendingId]);

  async function submit(body: CreateBookingRequest) {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await createBooking(body, keyRef.current);
      keyRef.current = crypto.randomUUID();
      if (result.status === 'pending' && result.payment) {
        // Leave the app for eSewa / Khalti. Keep the button disabled.
        startPayment(result.payment);
        return;
      }
      setBooking(result); // failed to start: show the result
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed');
      // A network error (TypeError from fetch) keeps the key so a retry is
      // safe; an HTTP error means the server decided, so start fresh.
      if (!(err instanceof TypeError)) keyRef.current = crypto.randomUUID();
    }
    setSubmitting(false);
  }

  /** Shows a booking the gateway just sent the user back for. */
  const resume = useCallback(async (id: number) => {
    setError(null);
    try {
      setBooking(await fetchBooking(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking not found');
    }
  }, []);

  function reset() {
    setBooking(null);
    setError(null);
  }

  return { booking, error, submitting, submit, resume, reset, setError };
}
