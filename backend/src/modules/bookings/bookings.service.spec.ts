import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BookingsService } from './bookings.service.js';
import { Booking } from './entities/booking.entity.js';
import { PaymentService } from './payments/payment.service.js';

describe('BookingsService', () => {
  let service: BookingsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: DataSource, useValue: { transaction: vi.fn() } },
        {
          provide: getRepositoryToken(Booking),
          useValue: { findOneBy: vi.fn(), findOneByOrFail: vi.fn() },
        },
        {
          provide: PaymentService,
          useValue: { initiate: vi.fn(), verify: vi.fn() },
        },
      ],
    }).compile();

    service = module.get<BookingsService>(BookingsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
