import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { IdempotencyKey } from '../../common/decorators/idempotency-key.decorator.js';
import { UserId } from '../../common/decorators/user-id.decorator.js';
import { BookingsService } from './bookings.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { BookingResponseDto } from './dto/booking-response.dto.js';
import { ListBookingsQueryDto } from './dto/list-bookings-query.dto.js';
import { PaginatedBookingsDto } from './dto/paginated-bookings.dto.js';
import { Booking } from './entities/booking.entity.js';
import { PaymentService } from './payments/payment.service.js';

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly bookingsService: BookingsService,
    private readonly payment: PaymentService,
  ) {}

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    description: 'Unique per booking attempt (8-100 chars)',
  })
  @ApiOperation({
    summary:
      'Reserve tickets and start payment. A "pending" booking carries `payment`: send the browser there',
  })
  async create(
    @UserId() userId: number,
    @IdempotencyKey() key: string,
    @Body() dto: CreateBookingDto,
  ): Promise<BookingResponseDto> {
    return this.toDto(await this.bookingsService.create(userId, dto, key));
  }

  @Get()
  @ApiOperation({
    summary: 'List your bookings, newest first, one page at a time',
  })
  async findMine(
    @UserId() userId: number,
    @Query() { page, limit }: ListBookingsQueryDto,
  ): Promise<PaginatedBookingsDto> {
    const [rows, total] = await this.bookingsService.findPageForUser(
      userId,
      page,
      limit,
    );
    return {
      items: rows.map((b) => BookingResponseDto.from(b)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get one of your bookings (confirms it if the gateway says paid)',
  })
  async findOne(
    @UserId() userId: number,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<BookingResponseDto> {
    const booking = await this.bookingsService.findOne(id, userId);
    return this.toDto(await this.bookingsService.settle(booking, true));
  }

  private toDto(booking: Booking): BookingResponseDto {
    return BookingResponseDto.from(booking, this.payment.instructions(booking));
  }
}
