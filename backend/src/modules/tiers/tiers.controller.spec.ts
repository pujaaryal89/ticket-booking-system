import { Test, TestingModule } from '@nestjs/testing';
import { TiersController } from './tiers.controller.js';
import { TiersService } from './tiers.service.js';

describe('TiersController', () => {
  let controller: TiersController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TiersController],
      providers: [
        {
          provide: TiersService,
          useValue: {
            create: vi.fn(),
            findAll: vi.fn(),
            findOne: vi.fn(),
            update: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<TiersController>(TiersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
