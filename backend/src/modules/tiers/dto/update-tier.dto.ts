import { PartialType } from '@nestjs/mapped-types';
import { CreateTierDto } from './create-tier.dto.js';

export class UpdateTierDto extends PartialType(CreateTierDto) {}
