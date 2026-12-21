import { UserRole } from '../../users/enums/user-role.enum.js';

export class AuthUserDto {
  id: number;
  email: string;
  name: string;
  role: UserRole;
}

export class AuthResponseDto {
  accessToken: string;
  /** Token lifetime in seconds. */
  expiresIn: number;
  user: AuthUserDto;
}
