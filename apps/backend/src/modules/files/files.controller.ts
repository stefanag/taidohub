import { Controller, Get, Param, ParseUUIDPipe, Res, type StreamableFile } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiParam, ApiTags } from '@nestjs/swagger';
import { type Response } from 'express';

import { ErrorEnvelopeDto } from '../../common/dto/error-envelope.dto.js';
import { ApiEndpoint } from '../../common/swagger/api-endpoint.decorator.js';
import { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';

import { sendStoredFile } from './file.response.js';
import { FilesService } from './files.service.js';

/**
 * Reading a stored file through the API. Private files are read only here;
 * public files are normally read at `/files/<id>.<ext>` and also work here.
 * Uploads go through the endpoint of what a file belongs to, not this
 * controller (see `file-purposes.ts`).
 *
 * There is no `@CheckAbility` gate: the permission depends on the file's
 * purpose, which only the row tells, so `FilesService.open` checks it with
 * the user's ability. The global `AuthGuard` still requires a session.
 */
@ApiTags('files')
@ApiCookieAuth('session')
@Controller('files')
export class FilesController {
  constructor(
    private readonly files: FilesService,
    private readonly abilityFactory: AbilityFactory,
  ) {}

  @Get(':id')
  @ApiParam({ name: 'id', description: 'File UUID.' })
  @ApiOkResponse({
    description: 'The file, as its own type.',
    content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiEndpoint({
    summary: "Read a stored file's content.",
    description: 'The file itself, with its own Content-Type. Its purpose decides who may read it.',
    operationId: 'FilesController_read',
    errorType: ErrorEnvelopeDto,
    errors: ['401', '403', '404'],
  })
  async read(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { file, size, stream } = await this.files.open(
      id,
      this.abilityFactory.createForUser(user),
    );
    return sendStoredFile(res, file, size, stream);
  }
}
