import { IsEnum, IsInt, Max, Min } from 'class-validator';
import { PaymentMethod } from '../enums/payment-method.enum.js';

export const MAX_TICKETS_PER_BOOKING = 10;

export class CreateBookingDto {
  @IsInt()
  @Min(1)
  tierId: number;

  // Capped per booking so a single request cannot take a whole tier.
  @IsInt()
  @Min(1)
  @Max(MAX_TICKETS_PER_BOOKING)
  quantity: number;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;
}
