import { ForbiddenError } from '@casl/ability';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ErrorCodes } from '@repo/contracts/errors';
import { STF_GRADING_THRESHOLDS, type GradingThresholds } from '@repo/contracts/grading-checklists';

import { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { DRIZZLE, type DrizzleDb } from '../../infrastructure/database/client.js';
import { type DbOrganisation } from '../../infrastructure/database/schema/index.js';
import { AuditLogService } from '../audit-log/audit-log.service.js';
import { LabelsService } from '../labels/labels.service.js';

import { OrganisationsRepository } from './organisations.repository.js';

import type {
  CreateOrganisationInput,
  FederationClubsResponse,
  IsoAlpha3,
  ListOrganisationsQuery,
  ListOrganisationsResponse,
  Organisation,
  OrganisationType,
  UpdateOrganisationInput,
} from '@repo/contracts/organisations';

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly repo: OrganisationsRepository,
    private readonly abilities: AbilityFactory,
    private readonly audit: AuditLogService,
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    @Inject(forwardRef(() => LabelsService))
    private readonly labels: LabelsService,
  ) {}

  /**
   * `[self, parent, …, root]` for another module's resolution logic (legal
   * texts, requirement sets). Empty when the organisation does not exist.
   */
  async getAncestorIds(orgId: string): Promise<string[]> {
    return this.repo.getAncestorIds(orgId);
  }

  /**
   * The score thresholds that apply to gradings organised by `orgId`: those
   * of the nearest federation up its ancestor chain (itself included) that
   * has set them, else STF's. No authorization check: the thresholds are
   * not secret and the caller decides what to show.
   */
  async gradingThresholdsFor(orgId: string): Promise<GradingThresholds> {
    for (const id of await this.repo.getAncestorIds(orgId)) {
      const row = await this.repo.findById(id);
      if (row && row.type !== 'club' && row.gradingThresholds) return row.gradingThresholds;
    }
    return STF_GRADING_THRESHOLDS;
  }

  /** National federations, for choosing one at self-registration. Public data. */
  async listNationalFederations(): Promise<DbOrganisation[]> {
    const { data } = await this.repo.list({ type: 'national_federation' });
    return data;
  }

  /** Every organisation, for another module's choosers (grading organisers); callers authorize. */
  async listAll(): Promise<DbOrganisation[]> {
    const { data } = await this.repo.list({});
    return data;
  }

  /** Every club, for choosing one to ask to join. Public-to-authenticated data. */
  async listClubs(): Promise<DbOrganisation[]> {
    const { data } = await this.repo.list({ type: 'club' });
    return data;
  }

  /** The organisation row, or null; no authorization check (callers decide). */
  async findById(id: string): Promise<DbOrganisation | null> {
    return this.repo.findById(id);
  }

  /** True when `id` is an existing national federation. */
  async isNationalFederation(id: string): Promise<boolean> {
    const row = await this.repo.findById(id);
    return row?.type === 'national_federation';
  }

  async list(
    query: ListOrganisationsQuery,
    user: AuthenticatedUser | null,
  ): Promise<ListOrganisationsResponse> {
    const { tag, category, ...rest } = query;
    const labelFilter: { tagIds?: string[]; categoryIds?: string[] } = {};
    if (tag) labelFilter.tagIds = tag;
    if (category) labelFilter.categoryIds = category;
    const filter = await this.labels.filterTargetsByLabels('organisation', labelFilter);
    const { data } = await this.repo.list(rest, filter.targetIds);
    // Filter to organisations the user can actually `read` as an instance.
    // A sysadmin's unconditional `manage all` matches every row; an
    // orgadmin/instructor only matches rows their memberships bind to.
    const ability = this.abilities.createForUser(user);
    const visible = data.filter((r) =>
      ability.can('read', { __caslSubjectType__: 'Organisation', id: r.id }),
    );
    return { data: visible.map((r) => this.toApi(r)), total: visible.length };
  }

  async findOne(id: string, user: AuthenticatedUser | null): Promise<Organisation> {
    const row = await this.requireById(id);
    this.assertCan(user, 'read', row.id);
    return this.toApi(row);
  }

  async create(input: CreateOrganisationInput, user: AuthenticatedUser): Promise<Organisation> {
    this.assertCan(user, 'create');
    await this.validateHierarchy(input.type, input.parentId);
    this.validateAgeBasisForType(input.type, input.gradingAgeBasis);
    this.validateThresholdsForType(input.type, input.gradingThresholds);
    return this.db.transaction(async (tx) => {
      const row = await this.repo.create(input, tx);
      const after = this.toApi(row);
      await this.audit.record({
        tx,
        entityType: 'organisation',
        entityId: row.id,
        action: 'create',
        userId: user.id,
        impersonatedById: user.impersonatedBy ?? null,
        actingUserId: null,
        before: null,
        after,
      });
      return after;
    });
  }

  async update(
    id: string,
    input: UpdateOrganisationInput,
    user: AuthenticatedUser,
  ): Promise<Organisation> {
    const existing = await this.requireById(id);
    this.assertCan(user, 'update', existing.id);

    if (input.parentId !== undefined) {
      await this.validateHierarchy(existing.type, input.parentId);
      if (input.parentId !== null) {
        await this.assertNoCycle(id, input.parentId);
      }
    }

    // The country/type cross-field rule can't be enforced by
    // `UpdateOrganisationSchema` — patches don't carry `type` (it's
    // immutable). Apply it here against the existing row's type.
    this.validateCountryForType(existing.type as OrganisationType, input.country);
    this.validateAgeBasisForType(existing.type as OrganisationType, input.gradingAgeBasis);
    this.validateThresholdsForType(existing.type as OrganisationType, input.gradingThresholds);

    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(id, input, tx);
      if (!row) throw new NotFoundException(this.notFound(id));
      const before = this.toApi(existing);
      const after = this.toApi(row);

      // Pure reparent → action = 'move'; otherwise 'update'.
      const inputKeys = Object.keys(input);
      const isOnlyParentChange =
        inputKeys.length === 1 &&
        inputKeys[0] === 'parentId' &&
        input.parentId !== existing.parentId;

      await this.audit.record({
        tx,
        entityType: 'organisation',
        entityId: row.id,
        action: isOnlyParentChange ? 'move' : 'update',
        userId: user.id,
        impersonatedById: user.impersonatedBy ?? null,
        actingUserId: null,
        before,
        after,
      });
      return after;
    });
  }

  /**
   * Sets or removes a Swedish club's SB&K number. Allowed for the club's
   * own admins and for the admins of any federation above it (a CASL rule
   * on the one field `sbkId`, matched against the club's ancestors), and
   * for sysadmin. Recorded in the audit log.
   */
  async setSbkId(id: string, sbkId: string | null, user: AuthenticatedUser): Promise<Organisation> {
    const existing = await this.requireById(id);
    const ancestorIds = await this.repo.getAncestorIds(id);
    const ability = this.abilities.forCurrentRequest();
    try {
      ForbiddenError.from(ability).throwUnlessCan(
        'update',
        { __caslSubjectType__: 'Organisation', id: existing.id, ancestorIds },
        'sbkId',
      );
    } catch (err) {
      if (err instanceof ForbiddenError) {
        throw new ForbiddenException({
          error: { code: ErrorCodes.FORBIDDEN, message: err.message },
        });
      }
      throw err;
    }

    if (existing.type !== 'club' || existing.country !== 'SWE') {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.SBK_ID_NOT_APPLICABLE,
          message: 'Only a Swedish club has an SB&K number.',
          details: { field: 'sbkId' },
        },
      });
    }
    if (sbkId !== null) {
      const holder = await this.repo.findBySbkId(sbkId);
      if (holder && holder.id !== id) this.throwSbkIdTaken(holder);
    }

    return this.db.transaction(async (tx) => {
      let row: DbOrganisation | null;
      try {
        row = await this.repo.setSbkId(id, sbkId, tx);
      } catch (err) {
        // Another request took the number between the check and the write.
        if (isUniqueViolation(err) && sbkId !== null) {
          const holder = await this.repo.findBySbkId(sbkId);
          if (holder) this.throwSbkIdTaken(holder);
        }
        throw err;
      }
      if (!row) throw new NotFoundException(this.notFound(id));
      const before = this.toApi(existing);
      const after = this.toApi(row);
      await this.audit.record({
        tx,
        entityType: 'organisation',
        entityId: row.id,
        action: 'update',
        userId: user.id,
        impersonatedById: user.impersonatedBy ?? null,
        actingUserId: null,
        before,
        after,
      });
      return after;
    });
  }

  /**
   * The clubs anywhere below an organisation, for its admins (and
   * sysadmin): where a federation's admins set its clubs' SB&K numbers.
   */
  async listClubsBelow(id: string, user: AuthenticatedUser): Promise<FederationClubsResponse> {
    const existing = await this.requireById(id);
    this.assertCan(user, 'update', existing.id);
    const rows = await this.repo.listClubsBelow(id);
    return { data: rows.map((r) => this.toApi(r)) };
  }

  private throwSbkIdTaken(holder: DbOrganisation): never {
    throw new ConflictException({
      error: {
        code: ErrorCodes.SBK_ID_TAKEN,
        message: `${holder.nameEn} already has this SB&K number.`,
        params: { club: holder.nameSv },
        details: { field: 'sbkId' },
      },
    });
  }

  async delete(id: string, user: AuthenticatedUser): Promise<void> {
    const existing = await this.requireById(id);
    this.assertCan(user, 'delete', existing.id);
    const childCount = await this.repo.countChildren(id);
    if (childCount > 0) {
      throw new ConflictException({
        error: {
          code: 'HAS_CHILDREN',
          message: `Organisation ${id} still has ${childCount} child(ren).`,
          params: { count: childCount },
        },
      });
    }
    // Detach any tag/category attachments first. `detachAllForTarget` does
    // not currently accept a transaction handle, so it runs outside the
    // delete tx — acceptable for Phase A since the worst-case interleaving
    // is orphaned attachment rows pointing at a still-extant org, which
    // resolves on the next delete attempt.
    await this.labels.detachAllForTarget('organisation', id);
    try {
      await this.deleteRow(id, existing, user);
    } catch (err) {
      // Gradings it organised are kept for the federation reports. A RESTRICT
      // foreign key reports 23001 (restrict_violation), NO ACTION 23503.
      const code = (err as { cause?: { code?: string } }).cause?.code;
      if (code === '23503' || code === '23001') {
        throw new ConflictException({
          error: {
            code: 'ORGANISATION_IN_USE',
            message: `Organisation ${id} is referenced by records that are kept, such as gradings.`,
          },
        });
      }
      throw err;
    }
  }

  private async deleteRow(
    id: string,
    existing: DbOrganisation,
    user: AuthenticatedUser,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.repo.delete(id, tx);
      await this.audit.record({
        tx,
        entityType: 'organisation',
        entityId: id,
        action: 'delete',
        userId: user.id,
        impersonatedById: user.impersonatedBy ?? null,
        actingUserId: null,
        before: this.toApi(existing),
        after: null,
      });
    });
  }

  private async validateHierarchy(type: OrganisationType, parentId: string | null): Promise<void> {
    if (type === 'international_federation') {
      if (parentId !== null) {
        throw new BadRequestException({
          error: {
            code: 'INVALID_PARENT',
            message: 'International federations cannot have a parent.',
          },
        });
      }
      return;
    }
    if (parentId === null) {
      throw new BadRequestException({
        error: { code: 'INVALID_PARENT', message: `A ${type} must have a parent.` },
      });
    }
    const parent = await this.repo.findById(parentId);
    if (!parent) {
      throw new BadRequestException({
        error: { code: 'INVALID_PARENT', message: `Parent ${parentId} not found.` },
      });
    }
    if (type === 'national_federation' && parent.type !== 'international_federation') {
      throw new BadRequestException({
        error: {
          code: 'INVALID_PARENT',
          message: 'National federations must be parented by an international federation.',
        },
      });
    }
    if (type === 'club' && parent.type !== 'national_federation' && parent.type !== 'club') {
      throw new BadRequestException({
        error: {
          code: 'INVALID_PARENT',
          message: 'A club must be parented by a national federation or another club.',
        },
      });
    }
  }

  private validateCountryForType(type: OrganisationType, country: string | null | undefined): void {
    if (country === undefined) return; // not being patched
    if (type === 'international_federation' && country !== null) {
      throw new BadRequestException({
        error: {
          code: 'INVALID_COUNTRY',
          message: 'International federations must not have a country.',
        },
      });
    }
    if (type !== 'international_federation' && country === null) {
      throw new BadRequestException({
        error: {
          code: 'INVALID_COUNTRY',
          message: 'Country is required for national federations and clubs.',
        },
      });
    }
  }

  /** Walk up from `parentId`; if we reach `nodeId`, that's a cycle. */
  private async assertNoCycle(nodeId: string, parentId: string): Promise<void> {
    let cursor: string | null = parentId;
    const visited = new Set<string>();
    while (cursor !== null) {
      if (cursor === nodeId) {
        throw new BadRequestException({
          error: { code: 'CYCLE', message: 'Reparenting would create a cycle.' },
        });
      }
      if (visited.has(cursor)) break;
      visited.add(cursor);
      const row = await this.repo.findById(cursor);
      cursor = row?.parentId ?? null;
    }
  }

  /**
   * Authorize `action` against the `Organisation` subject.
   *
   * When `organisationId` is supplied the check runs against an *instance*
   * subject so CASL evaluates the per-org `{ id }` conditions in the rule set
   * — a bare subject-type string would short-circuit to `true` for any user
   * who holds any `Organisation` rule, defeating per-org scoping. Omitting
   * `organisationId` (e.g. for `create`) means no `id` to match, so a
   * conditional `{ id: X }` orgadmin rule cannot satisfy it — only a
   * sysadmin's unconditional `manage all` passes.
   */
  private assertCan(
    user: AuthenticatedUser | null,
    action: 'create' | 'read' | 'update' | 'delete',
    organisationId?: string,
  ): void {
    // When `user` is non-null we can use the request-cached ability —
    // common case for every authenticated organisations endpoint.
    // When `user` is null we're in an anonymous-read code path; fall
    // back to the uncached factory call so the ability reflects the
    // anonymous rule set (which the cache wouldn't hold).
    const ability =
      user === null ? this.abilities.createForUser(null) : this.abilities.forCurrentRequest();
    const subject = organisationId
      ? ({ __caslSubjectType__: 'Organisation', id: organisationId } as const)
      : ({ __caslSubjectType__: 'Organisation' } as const);
    try {
      ForbiddenError.from(ability).throwUnlessCan(action, subject);
    } catch (err) {
      if (err instanceof ForbiddenError) {
        throw new ForbiddenException({
          error: { code: 'FORBIDDEN', message: err.message },
        });
      }
      throw err;
    }
  }

  private async requireById(id: string): Promise<DbOrganisation> {
    const row = await this.repo.findById(id);
    if (!row) throw new NotFoundException(this.notFound(id));
    return row;
  }

  private notFound(id: string) {
    return { error: { code: 'NOT_FOUND', message: `Organisation ${id} not found.` } };
  }

  /**
   * How age is counted for grading requirements is a national federation's
   * choice for its clubs (plan 2026-11-28-age-based-grading-requirements);
   * other organisation types cannot carry it. Who may change it is the usual
   * `update` on the federation: its orgadmin or sysadmin.
   */
  private validateAgeBasisForType(type: OrganisationType, basis: unknown): void {
    if (basis !== undefined && basis !== null && type !== 'national_federation') {
      throw new BadRequestException({
        error: {
          code: 'AGE_BASIS_FEDERATION_ONLY',
          message: 'Only a national federation sets how age is counted for grading.',
          details: { field: 'gradingAgeBasis' },
        },
      });
    }
  }

  /**
   * The score thresholds behind a grading's suggested result are a
   * federation's choice (plan 2026-12-10-grading-protocols §3.2); a club
   * cannot carry them. Who may change them is the usual `update` on the
   * federation: its orgadmin or sysadmin.
   */
  private validateThresholdsForType(type: OrganisationType, thresholds: unknown): void {
    if (thresholds !== undefined && thresholds !== null && type === 'club') {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.GRADING_THRESHOLDS_FEDERATION_ONLY,
          message: 'Only a federation sets the score thresholds for grading results.',
          details: { field: 'gradingThresholds' },
        },
      });
    }
  }

  private toApi(row: DbOrganisation): Organisation {
    return {
      id: row.id,
      parentId: row.parentId,
      type: row.type as OrganisationType,
      shortCode: row.shortCode,
      slug: row.slug,
      country: row.country as IsoAlpha3 | null,
      nameEn: row.nameEn,
      nameSv: row.nameSv,
      nameFi: row.nameFi,
      nameJa: row.nameJa,
      logoUrl: row.logoUrl,
      address: row.address,
      contactEmail: row.contactEmail,
      headInstructorId: row.headInstructorId,
      gradingAgeBasis: row.gradingAgeBasis,
      gradingThresholds: row.gradingThresholds ?? null,
      sbkId: row.sbkId,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}

/** A Postgres unique-constraint violation (SQLSTATE 23505), possibly wrapped by the driver. */
function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
}
