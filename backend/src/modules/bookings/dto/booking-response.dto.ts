import { Booking } from '../entities/booking.entity.js';
import { BookingStatus } from '../enums/booking-status.enum.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { type PaymentInstructions } from '../payments/payment-gateway.js';

export class BookingResponseDto {
  id: number;
  tierId: number;
  quantity: number;
  amountCents: number;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  paymentReference: string | null;
  createdAt: Date;
  /**
   * While `pending`: how the browser reaches the gateway (redirect to a URL,
   * or POST a form). Null once the booking is settled.
   */
  payment: PaymentInstructions | null;

  static from(
    b: Booking,
    payment: PaymentInstructions | null = null,
  ): BookingResponseDto {
    const dto = new BookingResponseDto();
    dto.id = b.id;
    dto.tierId = b.tierId;
    dto.quantity = b.quantity;
    dto.amountCents = b.amountCents;
    dto.status = b.status;
    dto.paymentMethod = b.paymentMethod;
    dto.paymentReference = b.paymentReference;
    dto.createdAt = b.createdAt;
    dto.payment = b.status === BookingStatus.PENDING ? payment : null;
    return dto;
  }
}
