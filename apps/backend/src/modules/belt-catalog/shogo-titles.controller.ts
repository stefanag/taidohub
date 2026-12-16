import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { FILE_PURPOSES } from '@repo/contracts/files';

import { ErrorEnvelopeDto } from '../../common/dto/error-envelope.dto.js';
import { ApiEndpoint } from '../../common/swagger/api-endpoint.decorator.js';
import { CheckAbility } from '../../infrastructure/ability/check-ability.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';
import { uploadFromRequest } from '../files/upload-request.js';

import { CreateShogoTitleDto } from './dto/create-shogo-title.dto.js';
import { ShogoTitleDto } from './dto/shogo-title.dto.js';
import { UpdateShogoTitleDto } from './dto/update-shogo-title.dto.js';
import { ShogoTitlesService } from './shogo-titles.service.js';

import type { ShogoTitle } from '@repo/contracts/shogo-titles';
import type { Request } from 'express';

@ApiTags('shogo-titles')
@ApiCookieAuth('session')
@Controller('shogo-titles')
export class ShogoTitlesController {
  constructor(private readonly shogos: ShogoTitlesService) {}

  @Get()
  @ApiEndpoint({
    summary: 'List shogo titles.',
    operationId: 'ShogoTitlesController_list',
    errorType: ErrorEnvelopeDto,
    errors: ['401'],
  })
  list(): Promise<ShogoTitle[]> {
    return this.shogos.list();
  }

  @Post()
  @CheckAbility('manage', 'ShogoTitle')
  @ApiBody({ type: CreateShogoTitleDto })
  @ApiCreatedResponse({ type: ShogoTitleDto })
  @ApiEndpoint({
    summary: 'Create a shogo title (sysadmin only).',
    operationId: 'ShogoTitlesController_create',
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403'],
  })
  create(
    @Body() body: CreateShogoTitleDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ShogoTitle> {
    return this.shogos.create(body, user);
  }

  @Patch(':code')
  @CheckAbility('manage', 'ShogoTitle')
  @ApiParam({ name: 'code', description: 'Shogo code.' })
  @ApiBody({ type: UpdateShogoTitleDto })
  @ApiOkResponse({ type: ShogoTitleDto })
  @ApiEndpoint({
    summary: 'Update a shogo title (sysadmin only).',
    operationId: 'ShogoTitlesController_update',
    ok: ShogoTitleDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  update(
    @Param('code') code: string,
    @Body() body: UpdateShogoTitleDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ShogoTitle> {
    return this.shogos.update(code, body, user);
  }

  @Delete(':code')
  @CheckAbility('manage', 'ShogoTitle')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam({ name: 'code', description: 'Shogo code.' })
  @ApiNoContentResponse({ description: 'Shogo title deleted.' })
  @ApiEndpoint({
    summary: 'Delete a shogo title (sysadmin only).',
    operationId: 'ShogoTitlesController_delete',
    errorType: ErrorEnvelopeDto,
    errors: ['401', '403', '404', '409'],
  })
  async remove(@Param('code') code: string): Promise<void> {
    await this.shogos.delete(code);
  }

  @Put(':code/image')
  @CheckAbility('manage', 'ShogoTitle')
  @ApiParam({ name: 'code', description: 'Shogo code.' })
  @ApiConsumes(...FILE_PURPOSES['belt-image'].types)
  @ApiBody({
    description:
      'The picture itself, at most 1 MB: PNG, JPEG, WebP or SVG. Its name may be sent URL-encoded in `X-File-Name`.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiOkResponse({ type: ShogoTitleDto })
  @ApiEndpoint({
    summary: "Set a shogo title's belt picture (sysadmin only).",
    description: 'Stored as a public file; the response carries its URL in `imageUrl`.',
    operationId: 'ShogoTitlesController_setImage',
    ok: ShogoTitleDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  setImage(
    @Param('code') code: string,
    @Req() req: Request,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ShogoTitle> {
    return this.shogos.setImage(code, uploadFromRequest(req), user);
  }

  @Delete(':code/image')
  @CheckAbility('manage', 'ShogoTitle')
  @ApiParam({ name: 'code', description: 'Shogo code.' })
  @ApiOkResponse({ type: ShogoTitleDto })
  @ApiEndpoint({
    summary: "Remove a shogo title's belt picture (sysadmin only).",
    operationId: 'ShogoTitlesController_removeImage',
    ok: ShogoTitleDto,
    errorType: ErrorEnvelopeDto,
    errors: ['401', '403', '404'],
  })
  removeImage(@Param('code') code: string): Promise<ShogoTitle> {
    return this.shogos.removeImage(code);
  }
}
