import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import { TiersService } from './tiers.service.js';
import { CreateTierDto } from './dto/create-tier.dto.js';
import { UpdateTierDto } from './dto/update-tier.dto.js';
import { TierResponseDto } from './dto/tier-response.dto.js';

@ApiTags('tiers')
@Controller('tiers')
export class TiersController {
  constructor(private readonly tiersService: TiersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a tier' })
  @ApiCreatedResponse({ type: TierResponseDto })
  @ApiConflictResponse({ description: 'Tier name already exists' })
  async create(@Body() dto: CreateTierDto) {
    return TierResponseDto.from(await this.tiersService.create(dto));
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List tiers' })
  @ApiOkResponse({ type: [TierResponseDto] })
  async findAll() {
    return (await this.tiersService.findAll()).map(TierResponseDto.from);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get a tier by id' })
  @ApiOkResponse({ type: TierResponseDto })
  @ApiNotFoundResponse({ description: 'Tier not found' })
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return TierResponseDto.from(await this.tiersService.findOne(id));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a tier' })
  @ApiOkResponse({ type: TierResponseDto })
  @ApiNotFoundResponse({ description: 'Tier not found' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTierDto,
  ) {
    return TierResponseDto.from(await this.tiersService.update(id, dto));
  }
}
