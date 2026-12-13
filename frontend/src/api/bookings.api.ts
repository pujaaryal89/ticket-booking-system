import type { Booking, CreateBookingRequest } from '../types';
import { request } from './client';

/**
 * The idempotency key identifies one checkout attempt. Re-sending the same key
 * (e.g. after a network timeout) returns the original booking instead of
 * booking twice.
 */
export function createBooking(
  body: CreateBookingRequest,
  idempotencyKey: string,
): Promise<Booking> {
  return request<Booking>('/bookings', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(body),
  });
}

export function fetchBooking(id: number): Promise<Booking> {
  return request<Booking>(`/bookings/${id}`);
}
