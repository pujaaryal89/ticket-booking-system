import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuthService } from './auth.service.js';

@Injectable()
export class RefreshTokenCleanupJob {
  private readonly logger = new Logger(RefreshTokenCleanupJob.name);

  constructor(private readonly auth: AuthService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async deleteExpired(): Promise<void> {
    const n = await this.auth.deleteExpiredTokens();
    if (n) this.logger.log(`Deleted ${n} expired refresh token(s)`);
  }
}
