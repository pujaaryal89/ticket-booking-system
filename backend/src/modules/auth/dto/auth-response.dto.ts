import { UserRole } from '../../users/enums/user-role.enum.js';

export class AuthResponseDto {
  accessToken: string;
  /** Token lifetime in seconds. */
  expiresIn: number;
  user: { id: number; email: string; name: string; role: UserRole };
}
