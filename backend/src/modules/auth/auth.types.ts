import type { Request } from 'express';
import { UserRole } from '../users/enums/user-role.enum.js';

export interface JwtPayload {
  sub: string; // user id (JWT convention: string)
  email: string;
  role: UserRole;
}

// What the guard puts on req.user for handlers and (later) role guards.
export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
}

export type AuthRequest = Request & { user?: AuthUser };
