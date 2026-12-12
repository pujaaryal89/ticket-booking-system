import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { TiersService } from './tiers.service.js';
import { Tier } from './entities/tier.entity.js';

describe('TiersService', () => {
  let service: TiersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TiersService,
        {
          provide: getRepositoryToken(Tier),
          useValue: {
            create: vi.fn(),
            save: vi.fn(),
            find: vi.fn(),
            findOneBy: vi.fn(),
            existsBy: vi.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<TiersService>(TiersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
