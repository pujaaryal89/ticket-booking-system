import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthRequest } from '../../modules/auth/auth.types.js';

// The authenticated user's id, set by JwtAuthGuard from the verified token.
export const UserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number => {
    const user = ctx.switchToHttp().getRequest<AuthRequest>().user;
    if (!user) throw new UnauthorizedException();
    return user.id;
  },
);
