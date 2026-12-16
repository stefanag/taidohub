import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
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

import {
  QuoteClubDto,
  QuoteDto,
  ImportQuotesDto,
  ImportQuotesResultDto,
  QuoteFileDto,
  QuoteScopeQueryDto,
  QuoteSettingsDto,
  QuoteSettingsQueryDto,
  RandomQuoteDto,
  SaveQuoteDto,
  SaveQuoteSettingsDto,
} from './dto/quote.dto.js';
import { QuotesService } from './quotes.service.js';

import type {
  ImportQuotesResult,
  Quote,
  QuoteClub,
  QuoteFile,
  QuoteSettings,
  RandomQuote,
} from '@repo/contracts/quotes';
import type { Request } from 'express';

/**
 * Dashboard quotes. Reading a random quote needs only a session; managing
 * needs `manage Quote`, and the service checks it again on the quote's own
 * organisation (a club, or null for the system standard quotes), which only
 * the query or the row tells.
 */
@ApiTags('quotes')
@ApiCookieAuth('session')
@Controller('quotes')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Get('random')
  @CheckAbility('read', 'Quote')
  @ApiOkResponse({ type: RandomQuoteDto })
  @ApiEndpoint({
    summary: 'A random quote for the dashboard.',
    description:
      "In all three languages. For a club member, from the club's own quotes together with the system quotes (only the club's own when it has turned the system quotes off and has some); for anyone else, a system quote. null when there is none.",
    operationId: 'QuotesController_random',
    ok: RandomQuoteDto,
    errorType: ErrorEnvelopeDto,
    errors: ['401'],
  })
  async random(@CurrentUser() user: AuthenticatedUser): Promise<RandomQuote> {
    return { quote: await this.quotes.random(user) };
  }

  @Get('clubs')
  @CheckAbility('read', 'Quote')
  @ApiOkResponse({ type: [QuoteClubDto] })
  @ApiEndpoint({
    summary: 'The clubs the caller may manage quotes for.',
    description: 'Empty for a user who manages no club quotes, so the page can say so.',
    operationId: 'QuotesController_clubs',
    errorType: ErrorEnvelopeDto,
    errors: ['401'],
  })
  clubs(@CurrentUser() user: AuthenticatedUser): Promise<QuoteClub[]> {
    return this.quotes.clubs(user);
  }

  // Before `:id`, so PUT /quotes/settings is not read as a quote id.
  @Get('settings')
  @CheckAbility('manage', 'Quote')
  @ApiOkResponse({ type: QuoteSettingsDto })
  @ApiEndpoint({
    summary: "A club's quote settings.",
    description: 'The defaults (system quotes included) when the club has saved none.',
    operationId: 'QuotesController_settings',
    ok: QuoteSettingsDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  settings(
    @Query() query: QuoteSettingsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<QuoteSettings> {
    return this.quotes.settings(user, query.organisationId);
  }

  @Put('settings')
  @CheckAbility('manage', 'Quote')
  @ApiBody({ type: SaveQuoteSettingsDto })
  @ApiEndpoint({
    summary: "Change a club's quote settings.",
    description:
      "includeSystemQuotes=false draws only from the club's own quotes, as long as it has any.",
    operationId: 'QuotesController_saveSettings',
    ok: QuoteSettingsDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  saveSettings(
    @Query() query: QuoteSettingsQueryDto,
    @Body() body: SaveQuoteSettingsDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<QuoteSettings> {
    return this.quotes.saveSettings(user, query.organisationId, body.includeSystemQuotes);
  }

  @Get('export')
  @CheckAbility('manage', 'Quote')
  @ApiOkResponse({ type: QuoteFileDto })
  @ApiEndpoint({
    summary: "The scope's quotes as a file.",
    description:
      'Texts, original text, sources and fallback background in all three languages; no pictures and no ids. For a club (organisationId) or the system standard quotes (scope=system, sysadmin).',
    operationId: 'QuotesController_export',
    ok: QuoteFileDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  exportFile(
    @Query() query: QuoteScopeQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<QuoteFile> {
    return this.quotes.exportFile(user, query);
  }

  @Post('import')
  @HttpCode(200)
  @CheckAbility('manage', 'Quote')
  @ApiBody({ type: ImportQuotesDto })
  @ApiEndpoint({
    summary: "Add a batch of a quote file's quotes to the scope.",
    description:
      'At most 50 quotes per request, added all or none. A quote with the same three texts as an existing one (or an earlier one in the batch) is skipped.',
    operationId: 'QuotesController_import',
    ok: ImportQuotesResultDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  importQuotes(
    @Query() query: QuoteScopeQueryDto,
    @Body() body: ImportQuotesDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ImportQuotesResult> {
    return this.quotes.importQuotes(user, query, body.quotes);
  }

  @Get()
  @CheckAbility('manage', 'Quote')
  @ApiOkResponse({ type: [QuoteDto] })
  @ApiEndpoint({
    summary: "A club's quotes, or the system standard quotes.",
    operationId: 'QuotesController_list',
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  list(
    @Query() query: QuoteScopeQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Quote[]> {
    return this.quotes.list(user, query);
  }

  @Post()
  @CheckAbility('manage', 'Quote')
  @ApiBody({ type: SaveQuoteDto })
  @ApiCreatedResponse({ type: QuoteDto })
  @ApiEndpoint({
    summary: "Add a quote to a club's or to the system standard quotes.",
    operationId: 'QuotesController_create',
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  create(
    @Query() query: QuoteScopeQueryDto,
    @Body() body: SaveQuoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Quote> {
    return this.quotes.create(user, query, body);
  }

  @Put(':id')
  @CheckAbility('manage', 'Quote')
  @ApiParam({ name: 'id', description: 'Quote UUID.' })
  @ApiBody({ type: SaveQuoteDto })
  @ApiEndpoint({
    summary: 'Change a quote.',
    operationId: 'QuotesController_update',
    ok: QuoteDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: SaveQuoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Quote> {
    return this.quotes.update(user, id, body);
  }

  @Delete(':id')
  @CheckAbility('manage', 'Quote')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam({ name: 'id', description: 'Quote UUID.' })
  @ApiEndpoint({
    summary: 'Delete a quote and its background picture.',
    operationId: 'QuotesController_delete',
    errorType: ErrorEnvelopeDto,
    errors: ['401', '403', '404'],
  })
  async delete(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.quotes.delete(user, id);
  }

  @Put(':id/background')
  @CheckAbility('manage', 'Quote')
  @ApiParam({ name: 'id', description: 'Quote UUID.' })
  @ApiConsumes(...FILE_PURPOSES['quote-background'].types)
  @ApiBody({
    description:
      'The picture itself, at most 2 MB: PNG, JPEG or WebP. Its name may be sent URL-encoded in `X-File-Name`. Stored as a private file: only signed-in users can read it.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiEndpoint({
    summary: "Set a quote's background picture.",
    operationId: 'QuotesController_setBackground',
    ok: QuoteDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  setBackground(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: Request,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Quote> {
    return this.quotes.setBackground(user, id, uploadFromRequest(req));
  }

  @Delete(':id/background')
  @CheckAbility('manage', 'Quote')
  @ApiParam({ name: 'id', description: 'Quote UUID.' })
  @ApiEndpoint({
    summary: "Remove a quote's background picture.",
    operationId: 'QuotesController_removeBackground',
    ok: QuoteDto,
    errorType: ErrorEnvelopeDto,
    errors: ['401', '403', '404'],
  })
  removeBackground(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Quote> {
    return this.quotes.removeBackground(user, id);
  }
}
