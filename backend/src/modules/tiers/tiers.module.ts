import { TypeOrmModule } from '@nestjs/typeorm';
import { Module } from '@nestjs/common';
import { TiersService } from './tiers.service.js';
import { TiersController } from './tiers.controller.js';
import { Tier } from './entities/tier.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Tier])],
  controllers: [TiersController],
  providers: [TiersService],
})
export class TiersModule {}
