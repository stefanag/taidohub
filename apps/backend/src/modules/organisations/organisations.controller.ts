import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';


import { ErrorEnvelopeDto } from '../../common/dto/error-envelope.dto.js';
import { ApiEndpoint } from '../../common/swagger/api-endpoint.decorator.js';
import { CheckAbility } from '../../infrastructure/ability/check-ability.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';

import { CreateOrganisationDto } from './dto/create-organisation.dto.js';
import { FederationClubsResponseDto } from './dto/federation-clubs-response.dto.js';
import { ListOrganisationsQueryDto } from './dto/list-organisations-query.dto.js';
import { ListOrganisationsResponseDto } from './dto/list-organisations-response.dto.js';
import { OrganisationDto } from './dto/organisation.dto.js';
import { SetSbkIdDto } from './dto/set-sbk-id.dto.js';
import { UpdateOrganisationDto } from './dto/update-organisation.dto.js';
import { OrganisationsService } from './organisations.service.js';

import type {
  FederationClubsResponse,
  ListOrganisationsResponse,
  Organisation,
} from '@repo/contracts/organisations';

@ApiTags('organisations')
@ApiCookieAuth('session')
@Controller('admin/organisations')
export class OrganisationsController {
  constructor(private readonly orgs: OrganisationsService) {}

  @Get()
  @ApiEndpoint({
    summary: 'List organisations (flat).',
    operationId: 'OrganisationsController_list',
    ok: ListOrganisationsResponseDto,
    errorType: ErrorEnvelopeDto,
    errors: ['401', '403'],
  })
  list(
    @Query() query: ListOrganisationsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ListOrganisationsResponse> {
    return this.orgs.list(query, user);
  }

  @Get(':id')
  @ApiParam({ name: 'id', description: 'Organisation UUID.' })
  @ApiEndpoint({
    summary: 'Get an organisation by id.',
    operationId: 'OrganisationsController_findOne',
    ok: OrganisationDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Organisation> {
    return this.orgs.findOne(id, user);
  }

  @Post()
  @ApiBody({ type: CreateOrganisationDto })
  @ApiCreatedResponse({ type: OrganisationDto })
  @ApiEndpoint({
    summary: 'Create an organisation.',
    operationId: 'OrganisationsController_create',
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403'],
  })
  create(
    @Body() body: CreateOrganisationDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Organisation> {
    return this.orgs.create(body, user);
  }

  @Patch(':id')
  @ApiParam({ name: 'id', description: 'Organisation UUID.' })
  @ApiBody({ type: UpdateOrganisationDto })
  @ApiOkResponse({ type: OrganisationDto })
  @ApiEndpoint({
    summary: 'Update or move an organisation.',
    operationId: 'OrganisationsController_update',
    ok: OrganisationDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404'],
  })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateOrganisationDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Organisation> {
    return this.orgs.update(id, body, user);
  }

  @Put(':id/sbk-id')
  @CheckAbility('update', 'Organisation')
  @ApiParam({ name: 'id', description: 'Club UUID.' })
  @ApiBody({ type: SetSbkIdDto })
  @ApiOkResponse({ type: OrganisationDto })
  @ApiEndpoint({
    summary: "Set or remove a Swedish club's SB&K number.",
    description:
      "For the club's admins, the admins of any federation above it, and sysadmin. 409 SBK_ID_TAKEN when another club has the number; 400 SBK_ID_NOT_APPLICABLE for anything but a Swedish club.",
    operationId: 'OrganisationsController_setSbkId',
    ok: OrganisationDto,
    errorType: ErrorEnvelopeDto,
    errors: ['400', '401', '403', '404', '409'],
  })
  setSbkId(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: SetSbkIdDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Organisation> {
    return this.orgs.setSbkId(id, body.sbkId, user);
  }

  @Get(':id/clubs')
  @CheckAbility('update', 'Organisation')
  @ApiParam({ name: 'id', description: 'Federation (or club) UUID.' })
  @ApiOkResponse({ type: FederationClubsResponseDto })
  @ApiEndpoint({
    summary: 'The clubs anywhere below an organisation.',
    description: "For the organisation's admins and sysadmin.",
    operationId: 'OrganisationsController_listClubsBelow',
    ok: FederationClubsResponseDto,
    errorType: ErrorEnvelopeDto,
    errors: ['401', '403', '404'],
  })
  listClubsBelow(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FederationClubsResponse> {
    return this.orgs.listClubsBelow(id, user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiParam({ name: 'id', description: 'Organisation UUID.' })
  @ApiNoContentResponse({ description: 'Organisation deleted.' })
  @ApiEndpoint({
    summary: 'Delete an organisation (must be childless).',
    operationId: 'OrganisationsController_delete',
    errorType: ErrorEnvelopeDto,
    errors: ['401', '403', '404', '409'],
  })
  async remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.orgs.delete(id, user);
  }
}
