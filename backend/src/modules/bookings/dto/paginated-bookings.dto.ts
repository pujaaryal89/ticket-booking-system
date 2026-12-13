import { BookingResponseDto } from './booking-response.dto.js';

export class PaginatedBookingsDto {
  items: BookingResponseDto[];
  /** Total bookings the user has, across all pages. */
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
