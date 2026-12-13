import { useEffect, useRef, useState } from 'react';
import { createBooking, fetchBooking } from '../api/bookings.api';
import type { Booking, CreateBookingRequest } from '../types';

export function useCreateBooking() {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // One key per checkout attempt. It survives retries of the same attempt and
  // is replaced only once the server has answered (success or business error),
  // so a double click or a retry after a timeout cannot book twice.
  const keyRef = useRef<string>(crypto.randomUUID());

  // A retry that arrives while the first request is still in payment returns
  // the booking as `pending`. Poll until the server settles it.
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
    }, 1500);
    return () => clearInterval(timer);
  }, [pendingId]);

  async function submit(body: CreateBookingRequest) {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await createBooking(body, keyRef.current);
      setBooking(result);
      keyRef.current = crypto.randomUUID();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed');
      // A network error (TypeError from fetch) keeps the key so a retry is
      // safe; an HTTP error means the server decided, so start fresh.
      if (!(err instanceof TypeError)) keyRef.current = crypto.randomUUID();
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setBooking(null);
    setError(null);
  }

  return { booking, error, submitting, submit, reset };
}
