import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';

// Reads the Idempotency-Key header. The max length matches varchar(100) on the column.
export const IdempotencyKey = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const key = ctx.switchToHttp().getRequest<Request>().headers[
      'idempotency-key'
    ];
    if (typeof key !== 'string' || key.length < 8 || key.length > 100) {
      throw new BadRequestException(
        'Idempotency-Key header is required (8-100 characters)',
      );
    }
    return key;
  },
);
