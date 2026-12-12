import { Tier } from '../entities/tier.entity.js';

export class TierResponseDto {
  id: number;
  name: string;
  priceCents: number;
  available: number;

  static from(tier: Tier): TierResponseDto {
    const dto = new TierResponseDto();
    dto.id = tier.id;
    dto.name = tier.name;
    dto.priceCents = tier.priceCents;
    dto.available = tier.available;
    return dto;
  }
}
