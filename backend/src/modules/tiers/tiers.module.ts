import { Module } from '@nestjs/common';
import { TiersService } from './tiers.service.js';
import { TiersController } from './tiers.controller.js';

@Module({
  controllers: [TiersController],
  providers: [TiersService],
})
export class TiersModule {}
