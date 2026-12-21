import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { type ConfigType } from '@nestjs/config';
import jwtConfig from '../../config/jwt.config.js';
import { User } from '../users/entities/user.entity.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { RolesGuard } from './roles.guard.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { RefreshTokenCleanupJob } from './refresh-token-cleanup.job.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, RefreshToken]),
    JwtModule.registerAsync({
      inject: [jwtConfig.KEY],
      useFactory: (cfg: ConfigType<typeof jwtConfig>) => ({
        secret: cfg.secret,
        signOptions: { expiresIn: cfg.expiresInSeconds, algorithm: 'HS256' },
        // Pin the algorithm on verify too (blocks alg-confusion tokens).
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    RefreshTokenCleanupJob,
    // Global guard: every route needs a token unless marked @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // Second guard (order matters): checks @Roles() using the user set above.
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
