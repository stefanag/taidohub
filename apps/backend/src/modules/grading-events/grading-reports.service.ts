import { ForbiddenException, Injectable } from '@nestjs/common';
import { ErrorCodes } from '@repo/contracts/errors';
import {
  GRADING_REPORT_COLUMNS,
  type GradingOrganisation,
  type GradingReportQuery,
  type GradingReportRow,
} from '@repo/contracts/grading-events';

import { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { OrganisationsService } from '../organisations/organisations.service.js';

import { GradingEventsRepository, type ReportRow } from './grading-events.repository.js';

/**
 * The basis for the grading reports to the national and international
 * federations (plan 2026-12-08 §4 "Reports to the federations", phase 4):
 * every passed grading (a pass, or a conditional pass whose condition was
 * fulfilled) at the gradings an organisation and, by default, those below it
 * organised, in the columns the federations ask for, as rows or CSV.
 *
 * An orgadmin reports on their own organisation and everything below it; a
 * sysadmin on any. The controller's CASL gate lets orgadmins and sysadmins
 * in; the organisation is checked here, as Hard Rule 2 asks.
 */
@Injectable()
export class GradingReportsService {
  constructor(
    private readonly repo: GradingEventsRepository,
    private readonly organisations: OrganisationsService,
    private readonly abilities: AbilityFactory,
  ) {}

  /** The organisations the caller can report on. */
  async organisationOptions(actor: AuthenticatedUser): Promise<GradingOrganisation[]> {
    const out: GradingOrganisation[] = [];
    for (const org of await this.organisations.listAll()) {
      if (await this.mayReport(actor, org.id)) {
        out.push({
          id: org.id,
          type: org.type,
          nameEn: org.nameEn,
          nameSv: org.nameSv,
          nameFi: org.nameFi,
        });
      }
    }
    return out;
  }

  async rows(actor: AuthenticatedUser, query: GradingReportQuery): Promise<GradingReportRow[]> {
    if (!(await this.mayReport(actor, query.organisationId))) {
      throw new ForbiddenException({
        error: {
          code: ErrorCodes.FORBIDDEN,
          message: 'Only the organisation’s admins (or those above it) see its grading results.',
        },
      });
    }
    const ids = query.includeDescendants
      ? await this.repo.subtreeIds(query.organisationId)
      : [query.organisationId];
    return (await this.repo.reportRows(ids, query.from, query.to)).map(toReportRow);
  }

  /** The same rows as CSV: the federations' columns, RFC 4180, CRLF, with a UTF-8 BOM for Excel. */
  async csv(actor: AuthenticatedUser, query: GradingReportQuery): Promise<string> {
    return toCsv(await this.rows(actor, query));
  }

  private async mayReport(actor: AuthenticatedUser, organisationId: string): Promise<boolean> {
    const ability = this.abilities.createForUser(actor);
    const chain = await this.organisations.getAncestorIds(organisationId);
    return chain.some((id) =>
      ability.can('read', { __caslSubjectType__: 'GradingResult', organisationId: id }),
    );
  }
}

/** First and last name from the snapshot; when the profile had none, split the display name. */
export function toReportRow(r: ReportRow): GradingReportRow {
  let firstName = r.taidokaFirstName;
  let lastName = r.taidokaLastName;
  if (!firstName && !lastName && r.taidokaName) {
    const parts = r.taidokaName.trim().split(/\s+/);
    lastName = parts.length > 1 ? parts.pop()! : null;
    firstName = parts.join(' ') || null;
  }
  const sex =
    r.taidokaSex === 'F' || r.taidokaSex === 'M' || r.taidokaSex === 'X' ? r.taidokaSex : null;
  return {
    enrolmentId: r.enrolmentId,
    eventId: r.eventId,
    firstName,
    lastName,
    dateOfBirth: r.taidokaBirthDate,
    sex,
    appliedGrade: r.appliedGrade,
    score: r.score,
    resultGrade: r.resultGrade ?? '',
    club: r.clubName,
    sbkId: r.clubSbkId,
    location: r.location,
    date: r.date,
  };
}

function csvCell(value: string | number | null): string {
  if (value === null) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: readonly GradingReportRow[]): string {
  const lines = [GRADING_REPORT_COLUMNS.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.firstName,
        r.lastName,
        r.dateOfBirth,
        r.sex,
        r.appliedGrade,
        r.score,
        r.resultGrade,
        r.club,
        r.sbkId,
        r.location,
        r.date,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
