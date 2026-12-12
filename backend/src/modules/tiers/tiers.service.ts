import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tier } from './entities/tier.entity.js';
import { CreateTierDto } from './dto/create-tier.dto.js';
import { UpdateTierDto } from './dto/update-tier.dto.js';

@Injectable()
export class TiersService {
  constructor(
    @InjectRepository(Tier) private readonly tiers: Repository<Tier>,
  ) {}

  async create(dto: CreateTierDto): Promise<Tier> {
    await this.assertNameFree(dto.name);
    return this.tiers.save(this.tiers.create(dto));
  }

  findAll(): Promise<Tier[]> {
    return this.tiers.find({ order: { id: 'ASC' } });
  }

  async findOne(id: number): Promise<Tier> {
    const tier = await this.tiers.findOneBy({ id });
    if (!tier) throw new NotFoundException(`Tier ${id} not found`);
    return tier;
  }

  async update(id: number, dto: UpdateTierDto): Promise<Tier> {
    const tier = await this.findOne(id);
    if (dto.name && dto.name !== tier.name) await this.assertNameFree(dto.name);
    return this.tiers.save(Object.assign(tier, dto));
  }

  private async assertNameFree(name: string) {
    if (await this.tiers.existsBy({ name })) {
      throw new ConflictException(`Tier "${name}" already exists`);
    }
  }
}
