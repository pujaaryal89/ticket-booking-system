import { Module } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { UsersController } from './users.controller.js';

@Module({
  import { Tier } from './entities/tier.entity.js';

  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
