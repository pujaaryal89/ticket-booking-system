import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  DataSource,
  EntityManager,
  IsNull,
  LessThan,
  Repository,
} from 'typeorm';
import jwtConfig from '../../config/jwt.config.js';
import { User } from '../users/entities/user.entity.js';
import { UserRole } from '../users/enums/user-role.enum.js';
import { AuthResponseDto, AuthUserDto } from './dto/auth-response.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import type { JwtPayload } from './auth.types.js';

const BCRYPT_ROUNDS = 10;
// Compared against when the email is unknown, so "no such user" and "wrong
// password" take about the same time (avoids leaking which emails exist).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

// Two tabs can refresh with the same cookie at the same moment: one wins,
// the other arrives with a token rotated a few ms ago. That is a race, not
// theft, so within this window we only answer 401 and keep the family alive.
const REUSE_GRACE_MS = 10_000;

// Refresh tokens are 256 random bits, so a fast hash is enough (bcrypt is for
// guessable passwords). SHA-256 is also deterministic, so we can look it up.
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const toUserDto = (user: User): AuthUserDto => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
});

/** The body goes in the JSON response; the refresh token goes in a cookie. */
export interface AuthResult {
  body: AuthResponseDto;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
    private readonly jwt: JwtService,
    @Inject(jwtConfig.KEY) private readonly cfg: ConfigType<typeof jwtConfig>,
  ) {}

  /**
   * Creates the account only. No tokens: the user logs in afterwards, so
   * sessions start in one place (login), and email verification can be
   * added later without handing out tokens to unverified accounts.
   */
  async register(dto: RegisterDto): Promise<AuthUserDto> {
    const email = dto.email.toLowerCase();
    if (await this.users.existsBy({ email })) {
      throw new ConflictException('Email already registered');
    }
    // Role is never taken from the request body. It comes from server config
    // (USER unless REGISTER_AS_ADMIN=true, a temporary dev convenience).
    const user = await this.users.save(
      this.users.create({
        email,
        name: dto.name,
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        role: this.cfg.registerAsAdmin ? UserRole.ADMIN : UserRole.USER,
      }),
    );
    return toUserDto(user);
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email: dto.email.toLowerCase() })
      .getOne();

    const ok = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_HASH,
    );
    if (!user || !ok)
      throw new UnauthorizedException('Invalid email or password');
    return this.issue(user); // a new login starts a new family
  }

  /**
   * Rotation: a refresh token works once. Using it revokes it and returns a
   * new pair in the same family. A token that comes back after being used
   * was copied by someone, so the whole family is revoked (reuse detection).
   */
  async refresh(raw: string): Promise<AuthResult> {
    const token = await this.refreshTokens.findOne({
      where: { tokenHash: sha256(raw) },
      relations: { user: true },
    });
    if (!token) throw new UnauthorizedException('Invalid refresh token');

    if (token.revokedAt) {
      // Outside any transaction on purpose: the 401 below must not roll the
      // revocation back.
      const age = Date.now() - token.revokedAt.getTime();
      if (age > REUSE_GRACE_MS) {
        await this.revokeFamily(token.familyId);
        this.logger.warn(
          `Refresh token reuse for user ${token.userId}: family revoked`,
        );
      }
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (token.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    return this.dataSource.transaction(async (manager) => {
      // Claim the token in one statement, like the stock decrement: if two
      // requests race, only one UPDATE matches `revoked_at IS NULL`.
      const claimed = await manager.update(
        RefreshToken,
        { id: token.id, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
      if (!claimed.affected) {
        throw new UnauthorizedException('Invalid refresh token');
      }
      // token.user is read fresh from the DB, so a role change applies here.
      return this.issue(token.user, manager, token.familyId);
    });
  }

  /** Logs out this device: revokes the token's family. Never throws. */
  async logout(raw: string): Promise<void> {
    const token = await this.refreshTokens.findOneBy({
      tokenHash: sha256(raw),
    });
    if (token) await this.revokeFamily(token.familyId);
  }

  /** Logs out every device of the user. */
  async logoutAll(userId: number): Promise<void> {
    await this.refreshTokens.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  /**
   * Deletes tokens expired for over a day. Revoked tokens are kept until they
   * expire, because reuse detection needs them to recognise a replay.
   */
  async deleteExpiredTokens(): Promise<number> {
    const res = await this.refreshTokens.delete({
      expiresAt: LessThan(new Date(Date.now() - 24 * 60 * 60 * 1000)),
    });
    return res.affected ?? 0;
  }

  private async revokeFamily(familyId: string): Promise<void> {
    // `revokedAt: IsNull()` keeps the original time on tokens already revoked.
    await this.refreshTokens.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private async issue(
    user: User,
    manager: EntityManager = this.dataSource.manager,
    familyId: string = randomUUID(),
  ): Promise<AuthResult> {
    const payload: JwtPayload = {
      sub: String(user.id),
      email: user.email,
      role: user.role,
    };
    return {
      body: {
        accessToken: await this.jwt.signAsync(payload),
        expiresIn: this.cfg.expiresInSeconds,
        user: toUserDto(user),
      },
      refreshToken: await this.issueRefreshToken(manager, user.id, familyId),
    };
  }

  private async issueRefreshToken(
    manager: EntityManager,
    userId: number,
    familyId: string,
  ): Promise<string> {
    const raw = randomBytes(32).toString('base64url');
    await manager.insert(RefreshToken, {
      userId,
      familyId,
      tokenHash: sha256(raw),
      expiresAt: new Date(Date.now() + this.cfg.refreshExpiresInSeconds * 1000),
      revokedAt: null,
    });
    return raw; // handed to the client once (in a cookie), never stored
  }
}
