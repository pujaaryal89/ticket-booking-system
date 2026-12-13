import { useRef, useState } from 'react';
import { createBooking } from '../api/bookings.api';
import type { Booking, CreateBookingRequest } from '../types';

export function useCreateBooking() {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // One key per checkout attempt. It survives retries of the same attempt and
  // is replaced only once the server has answered (success or business error),
  // so a double click or a retry after a timeout cannot book twice.
  const keyRef = useRef<string>(crypto.randomUUID());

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
