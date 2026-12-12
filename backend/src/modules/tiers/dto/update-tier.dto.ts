import { PartialType } from '@nestjs/swagger';
import { CreateTierDto } from './create-tier.dto.js';

export class UpdateTierDto extends PartialType(CreateTierDto) {}
