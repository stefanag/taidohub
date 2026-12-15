import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { ApiOkResponse, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import { BELT_IMAGE_TYPES, type PublicRankResponse } from '@repo/contracts/ranks';

import { ErrorEnvelopeDto } from '../../common/dto/error-envelope.dto.js';
import { ApiEndpoint } from '../../common/swagger/api-endpoint.decorator.js';
import { Public } from '../../infrastructure/auth/public.decorator.js';

import { sendBeltImage } from './belt-image.response.js';
import { BeltRanksService } from './belt-ranks.service.js';
import { PublicRankResponseDto } from './dto/public-rank-response.dto.js';


import type { Response } from 'express';

@ApiTags('public-ranks')
@Controller('public/ranks')
export class PublicBeltRanksController {
  constructor(private readonly ranks: BeltRanksService) {}

  @Get(':slug')
  @Public()
  @ApiParam({ name: 'slug', description: 'URL slug.' })
  @ApiEndpoint({
    summary: 'Public rank lookup by slug. Returns 404 when not publicly visible.',
    operationId: 'PublicBeltRanksController_findBySlug',
    ok: PublicRankResponseDto,
    errorType: ErrorEnvelopeDto,
    errors: ['404'],
  })
  findBySlug(@Param('slug') slug: string): Promise<PublicRankResponse> {
    return this.ranks.findPublicBySlug(slug);
  }

  @Get(':slug/image')
  @Public()
  @ApiParam({ name: 'slug', description: 'URL slug.' })
  @ApiProduces(...BELT_IMAGE_TYPES)
  @ApiOkResponse({ description: "The rank's picture." })
  @ApiEndpoint({
    summary: "A publicly visible rank's picture, by slug. 404 when it has none or is not public.",
    operationId: 'PublicBeltRanksController_findImageBySlug',
    errorType: ErrorEnvelopeDto,
    errors: ['404'],
  })
  async findImageBySlug(
    @Param('slug') slug: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    return sendBeltImage(res, await this.ranks.getPublicImage(slug), 'public');
  }
}
