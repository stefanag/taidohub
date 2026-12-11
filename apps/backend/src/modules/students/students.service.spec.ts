import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AppAbility } from '../../infrastructure/ability/ability.types.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import {
  type ProgressRepository,
  type ProgressRow,
} from '../progress/progress.repository.js';
import { type OrganisationsService } from '../organisations/organisations.service.js';
import { type ProgressService } from '../progress/progress.service.js';

import { StudentAbilityRules } from './students.abilities.js';
import { type StudentsRepository } from './students.repository.js';
import { StudentsService } from './students.service.js';

import type { StudentRosterRow } from '@repo/contracts/students';

// ── Shared fixtures ────────────────────────────────────────────────────
function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'u-1',
    email: 'u@example.com',
    emailVerified: true,
    name: null,
    image: null,
    role: 'user',
    locale: 'en',
    deactivatedAt: null,
    memberships: [],
    ...overrides,
  };
}

function progressRow(overrides: Partial<ProgressRow> = {}): ProgressRow {
  return {
    id: 'pr-1',
    userId: 'student-1',
    contentType: 'technique',
    techniqueId: 't-1',
    patternId: null,
    status: 'learning',
    studentNotes: '',
    instructorNotes: '',
    lastPracticedAt: null,
    createdAt: new Date('2026-06-10T00:00:00Z'),
    updatedAt: new Date('2026-06-10T00:00:00Z'),
    ...overrides,
  };
}

function rosterRow(overrides: Partial<StudentRosterRow> = {}): StudentRosterRow {
  return {
    userId: 'student-1',
    name: 'Stu Dent',
    email: 'stu@example.com',
    organisations: [{ id: 'org-a', name: 'Org A' }],
    progressSummary: {
      not_started: 0,
      learning: 0,
      competent: 0,
      grading_ready: 0,
    },
    ...overrides,
  };
}

interface Harness {
  service: StudentsService;
  repo: {
    listStudentIdsInOrgs: ReturnType<typeof vi.fn>;
    listRosterByUserIds: ReturnType<typeof vi.fn>;
    listAllRoster: ReturnType<typeof vi.fn>;
    listOrgIdsForUser: ReturnType<typeof vi.fn>;
  };
  progress: {
    toApi: ReturnType<typeof vi.fn>;
    upsertOnBehalfOf: ReturnType<typeof vi.fn>;
    deleteOnBehalfOf: ReturnType<typeof vi.fn>;
  };
  progressRepo: {
    listByUser: ReturnType<typeof vi.fn>;
  };
  abilities: { createForUser: ReturnType<typeof vi.fn> };
  abilityStub: { can: ReturnType<typeof vi.fn>; cannot: ReturnType<typeof vi.fn> };
  organisations: { findById: ReturnType<typeof vi.fn> };
}

function build(
  opts: {
    canManage?: boolean;
    orgIdsForStudent?: string[];
  } = {},
): Harness {
  const canManage = opts.canManage ?? true;

  const repo = {
    listStudentIdsInOrgs: vi.fn().mockResolvedValue([]),
    listRosterByUserIds: vi.fn().mockResolvedValue([]),
    listAllRoster: vi.fn().mockResolvedValue([]),
    listOrgIdsForUser: vi
      .fn()
      .mockResolvedValue(opts.orgIdsForStudent ?? ['org-a']),
  };

  const progress = {
    toApi: vi.fn((row: ProgressRow) => ({
      id: row.id,
      userId: row.userId,
      contentType: row.contentType,
      techniqueId: row.techniqueId,
      patternId: row.patternId,
      status: row.status,
      studentNotes: row.studentNotes,
      instructorNotes: row.instructorNotes,
      lastPracticedAt: row.lastPracticedAt,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
    upsertOnBehalfOf: vi.fn(),
    deleteOnBehalfOf: vi.fn().mockResolvedValue(undefined),
  };

  const progressRepo = {
    listByUser: vi.fn().mockResolvedValue([]),
  };

  const abilityStub = {
    can: vi.fn().mockReturnValue(canManage),
    cannot: vi.fn().mockReturnValue(!canManage),
  };
  const abilities = {
    createForUser: vi.fn().mockReturnValue(abilityStub),
  };
  const organisations = {
    findById: vi.fn(async (id: string) =>
      id === 'gone' ? null : { id, type: id === 'fed' ? 'national_federation' : 'club' },
    ),
  };

  const service = new StudentsService(
    repo as unknown as StudentsRepository,
    progress as unknown as ProgressService,
    progressRepo as unknown as ProgressRepository,
    abilities as unknown as AbilityFactory,
    organisations as unknown as OrganisationsService,
  );

  return { service, repo, progress, progressRepo, abilities, abilityStub, organisations };
}

// ── myMemberships ─────────────────────────────────────────────────────

describe('StudentsService.myMemberships', () => {
  it("adds each membership's organisation type, looking each organisation up once", async () => {
    const { service, organisations } = build();
    const actor = {
      id: 'u1',
      role: 'user',
      memberships: [
        { organisationId: 'club', role: 'orgadmin' },
        { organisationId: 'club', role: 'instructor' },
        { organisationId: 'fed', role: 'orgadmin' },
        { organisationId: 'gone', role: 'student' },
      ],
    } as unknown as AuthenticatedUser;

    await expect(service.myMemberships(actor)).resolves.toEqual([
      { organisationId: 'club', role: 'orgadmin', organisationType: 'club' },
      { organisationId: 'club', role: 'instructor', organisationType: 'club' },
      { organisationId: 'fed', role: 'orgadmin', organisationType: 'national_federation' },
    ]);
    expect(organisations.findById).toHaveBeenCalledTimes(3);
  });
});

// ── listRoster ─────────────────────────────────────────────────────────
describe('StudentsService.listRoster', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists students from the caller's instructor and orgadmin orgs (excluding self)", async () => {
    const harness = build();
    harness.repo.listStudentIdsInOrgs.mockResolvedValue(['s-1', 's-2']);
    const rows = [
      rosterRow({ userId: 's-1', name: 'A' }),
      rosterRow({ userId: 's-2', name: 'B' }),
    ];
    harness.repo.listRosterByUserIds.mockResolvedValue(rows);

    const actor = makeUser({
      id: 'instr-1',
      memberships: [
        { organisationId: 'org-a', role: 'instructor' },
        { organisationId: 'org-b', role: 'orgadmin' },
      ],
    });

    const out = await harness.service.listRoster(actor);

    expect(harness.repo.listStudentIdsInOrgs).toHaveBeenCalledWith(
      ['org-a', 'org-b'],
      'instr-1',
    );
    expect(harness.repo.listRosterByUserIds).toHaveBeenCalledWith(['s-1', 's-2']);
    expect(harness.repo.listAllRoster).not.toHaveBeenCalled();
    expect(out).toEqual(rows);
  });

  it('sysadmin gets the unfiltered roster', async () => {
    const harness = build();
    const rows = [rosterRow({ userId: 's-1' })];
    harness.repo.listAllRoster.mockResolvedValue(rows);

    const out = await harness.service.listRoster(
      makeUser({ role: 'sysadmin' }),
    );

    expect(harness.repo.listAllRoster).toHaveBeenCalledTimes(1);
    expect(harness.repo.listStudentIdsInOrgs).not.toHaveBeenCalled();
    expect(harness.repo.listRosterByUserIds).not.toHaveBeenCalled();
    expect(out).toEqual(rows);
  });

  it('lists students for an orgadmin who is not an instructor', async () => {
    const harness = build();
    const actor = makeUser({
      id: 'admin-1',
      memberships: [{ organisationId: 'org-a', role: 'orgadmin' }],
    });

    await harness.service.listRoster(actor);

    expect(harness.repo.listStudentIdsInOrgs).toHaveBeenCalledWith(['org-a'], 'admin-1');
  });

  it('throws Forbidden when the caller is neither instructor nor orgadmin anywhere', async () => {
    const harness = build();
    const actor = makeUser({
      memberships: [{ organisationId: 'org-a', role: 'student' }],
    });

    await expect(harness.service.listRoster(actor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    expect(harness.repo.listStudentIdsInOrgs).not.toHaveBeenCalled();
    expect(harness.repo.listAllRoster).not.toHaveBeenCalled();
  });
});

// ── getStudentProgress (CASL boundary) ─────────────────────────────────
// Uses the real Student rules: the point of these tests is that the
// unconditional class-level `read Student` does not leak every student.
describe('StudentsService.getStudentProgress', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function withRealRules(orgIdsForStudent: string[]): Harness {
    const harness = build({ orgIdsForStudent });
    harness.abilities.createForUser.mockImplementation((user: AuthenticatedUser) => {
      const builder = new AbilityBuilder<AppAbility>(createMongoAbility);
      new StudentAbilityRules().contributeTo(builder, user);
      return builder.build();
    });
    return harness;
  }

  it.each([
    ['an instructor in the same organisation', 'instructor' as const],
    ['an orgadmin in the same organisation', 'orgadmin' as const],
  ])('lets %s read', async (_label, role) => {
    const harness = withRealRules(['org-a']);
    harness.progressRepo.listByUser.mockResolvedValue([
      progressRow({ id: 'pr-1' }),
      progressRow({ id: 'pr-2' }),
    ]);

    const out = await harness.service.getStudentProgress(
      makeUser({ id: 'staff-1', memberships: [{ organisationId: 'org-a', role }] }),
      'student-1',
    );

    expect(harness.progressRepo.listByUser).toHaveBeenCalledWith('student-1');
    expect(out).toHaveLength(2);
    expect(out[0]!.id).toBe('pr-1');
  });

  it.each([
    ['an instructor in another organisation', 'instructor' as const],
    ['an orgadmin in another organisation', 'orgadmin' as const],
    ['a student in the same organisation', 'student' as const],
  ])('403s for %s', async (label, role) => {
    const harness = withRealRules(['org-z']);
    const orgId = label.includes('same') ? 'org-z' : 'org-a';

    await expect(
      harness.service.getStudentProgress(
        makeUser({ id: 'staff-1', memberships: [{ organisationId: orgId, role }] }),
        'student-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(harness.progressRepo.listByUser).not.toHaveBeenCalled();
  });

  it('lets a sysadmin read any student', async () => {
    const harness = withRealRules(['org-z']);

    await harness.service.getStudentProgress(makeUser({ role: 'sysadmin' }), 'student-1');

    expect(harness.progressRepo.listByUser).toHaveBeenCalledWith('student-1');
  });
});

// ── upsertStudentProgress ──────────────────────────────────────────────
describe('StudentsService.upsertStudentProgress', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('delegates to progress.upsertOnBehalfOf with instructor notes (never student notes)', async () => {
    const harness = build({ canManage: true });
    const created = progressRow({
      id: 'pr-new',
      instructorNotes: 'work on stance',
    });
    harness.progress.upsertOnBehalfOf.mockResolvedValue({
      id: created.id,
      userId: created.userId,
      contentType: created.contentType,
      techniqueId: created.techniqueId,
      patternId: created.patternId,
      status: created.status,
      studentNotes: created.studentNotes,
      instructorNotes: created.instructorNotes,
      lastPracticedAt: created.lastPracticedAt,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    });

    const actor = makeUser({ id: 'instr-1' });
    const input = { status: 'learning' as const, instructorNotes: 'work on stance' };

    const out = await harness.service.upsertStudentProgress(
      actor,
      'student-1',
      'technique',
      't-1',
      input,
    );

    expect(harness.progress.upsertOnBehalfOf).toHaveBeenCalledTimes(1);
    const [callActor, callStudent, callType, callId, callInput] =
      harness.progress.upsertOnBehalfOf.mock.calls[0]!;
    expect(callActor).toBe(actor);
    expect(callStudent).toBe('student-1');
    expect(callType).toBe('technique');
    expect(callId).toBe('t-1');
    expect(callInput).toMatchObject({ instructorNotes: 'work on stance' });
    expect(callInput).not.toHaveProperty('studentNotes');
    expect(out.id).toBe('pr-new');
  });

  it('passes the actor through so the audit row records actingUserId', async () => {
    const harness = build({ canManage: true });
    harness.progress.upsertOnBehalfOf.mockResolvedValue({} as never);

    const actor = makeUser({ id: 'instr-1' });
    await harness.service.upsertStudentProgress(
      actor,
      'student-1',
      'technique',
      't-1',
      { status: 'learning', instructorNotes: '' },
    );

    // The actor object is forwarded verbatim — `upsertOnBehalfOf` stamps
    // `actingUserId = actor.id` on the audit row. Asserting on the actor
    // identity here is the closest the service spec can get without
    // re-implementing ProgressService.
    const [forwardedActor] = harness.progress.upsertOnBehalfOf.mock.calls[0]!;
    expect(forwardedActor).toBe(actor);
    expect((forwardedActor as AuthenticatedUser).id).toBe('instr-1');
  });

  it('403s before touching ProgressService when CASL denies', async () => {
    const harness = build({ canManage: false });

    await expect(
      harness.service.upsertStudentProgress(
        makeUser({ id: 'instr-1' }),
        'student-1',
        'technique',
        't-1',
        { status: 'learning', instructorNotes: '' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(harness.progress.upsertOnBehalfOf).not.toHaveBeenCalled();
  });
});

// ── deleteStudentProgress ──────────────────────────────────────────────
describe('StudentsService.deleteStudentProgress', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('runs the manage-student check first, then delegates to progress.deleteOnBehalfOf', async () => {
    const harness = build({ canManage: true });
    const actor = makeUser({ id: 'instr-1' });

    await harness.service.deleteStudentProgress(
      actor,
      'student-1',
      'technique',
      't-1',
    );

    expect(harness.abilities.createForUser).toHaveBeenCalledWith(actor);
    expect(harness.repo.listOrgIdsForUser).toHaveBeenCalledWith('student-1');
    expect(harness.progress.deleteOnBehalfOf).toHaveBeenCalledWith(
      actor,
      'student-1',
      'technique',
      't-1',
    );

    // Order check: ability must be queried BEFORE delegating.
    const cannotOrder = harness.abilityStub.cannot.mock.invocationCallOrder[0]!;
    const deleteOrder =
      harness.progress.deleteOnBehalfOf.mock.invocationCallOrder[0]!;
    expect(cannotOrder).toBeLessThan(deleteOrder);
  });

  it('403s and skips the delete when CASL denies', async () => {
    const harness = build({ canManage: false });

    await expect(
      harness.service.deleteStudentProgress(
        makeUser({ id: 'instr-1' }),
        'student-1',
        'technique',
        't-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(harness.progress.deleteOnBehalfOf).not.toHaveBeenCalled();
  });
});
