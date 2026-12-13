import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';

// Temporary stand-in for auth: the caller identifies itself with X-User-Id.
// Swap this for a JWT guard later; controllers keep using @UserId().
export const UserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number => {
    const raw = ctx.switchToHttp().getRequest<Request>().headers['x-user-id'];
    const id = Number(raw);
    if (typeof raw !== 'string' || !Number.isInteger(id) || id < 1) {
      throw new BadRequestException(
        'X-User-Id header must be a positive integer',
      );
    }
    return id;
  },
);
