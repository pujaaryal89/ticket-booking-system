import { Booking } from '../entities/booking.entity.js';
import { BookingStatus } from '../enums/booking-status.enum.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';

export class BookingResponseDto {
  id: number;
  tierId: number;
  quantity: number;
  amountCents: number;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  paymentReference: string | null;
  createdAt: Date;

  static from(b: Booking): BookingResponseDto {
    const dto = new BookingResponseDto();
    dto.id = b.id;
    dto.tierId = b.tierId;
    dto.quantity = b.quantity;
    dto.amountCents = b.amountCents;
    dto.status = b.status;
    dto.paymentMethod = b.paymentMethod;
    dto.paymentReference = b.paymentReference;
    dto.createdAt = b.createdAt;
    return dto;
  }
}
