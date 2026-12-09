import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DRIZZLE } from '../../infrastructure/database/client.js';
import { RankRequirementsService } from '../grading-requirements/rank-requirements.service.js';

import { RankHistoryAuthService } from './rank-history.auth.service.js';
import { RankHistoryRepository } from './rank-history.repository.js';
import { RankHistoryService } from './rank-history.service.js';

/** Requirement resolution used for the verification snapshot. */
const requirements = {
  locateForUser: vi.fn().mockResolvedValue({
    setId: 'set-1',
    setName: 'STF 2024',
    ageGroup: { id: 'ag-1', ageFrom: 12, ageTo: 15 },
    ageGroups: [],
    ageBasis: 'age_reached_in_grading_year',
    ageUnknown: false,
  }),
};

const sysadmin = {
  id: 'u-sys',
  email: 'sys@example.com',
  emailVerified: true,
  name: 'Sys',
  image: null,
  role: 'sysadmin' as const,
  locale: 'en',
  deactivatedAt: null,
  memberships: [],
};
const user = { ...sysadmin, id: 'u-actor', role: 'user' as const };

const UUID = '11111111-1111-1111-1111-111111111111';

function externalRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'r-1',
    userId: 'u-subject',
    rankId: UUID,
    shogoTitle: null,
    date: '2024-09-01',
    result: 'pass',
    source: 'external',
    eventId: null,
    recordedByUserId: 'u-actor',
    examinerName: null,
    organisationName: null,
    notes: null,
    verified: false,
    verifiedByUserId: null,
    verifiedAt: null,
    createdAt: new Date(),
    updatedAt: null,
    updatedByUserId: null,
    judgedSetId: null,
    judgedSetName: null,
    judgedAgeGroupId: null,
    judgedAgeFrom: null,
    judgedAgeTo: null,
    judgedAgeBasis: null,
    ...overrides,
  };
}

function eventRow(overrides: Partial<Record<string, unknown>> = {}) {
  return externalRow({
    source: 'event',
    eventId: 'ev-1',
    recordedByUserId: 'u-event',
    verified: true,
    verifiedByUserId: 'u-event',
    verifiedAt: new Date(),
    ...overrides,
  });
}

function repoStub() {
  return {
    findById: vi.fn(),
    findByIdJoined: vi.fn(),
    listByUser: vi.fn(),
    listByUserJoined: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    findHighestVerifiedShogo: vi.fn().mockResolvedValue(null),
    deleteAllForUser: vi.fn().mockResolvedValue(0),
  } satisfies Record<keyof RankHistoryRepository, ReturnType<typeof vi.fn>>;
}

function authStub() {
  return {
    loadRoleContext: vi.fn().mockResolvedValue({
      isSysadmin: true,
      headInstructorOf: new Set<string>(),
      sharesOrgWithSubject: false,
      instructorLinks: new Set<string>(),
      gradingOfficerCaps: new Map<string, number>(),
      subjectUserId: 'u-subject',
    }),
    canRead: vi.fn().mockResolvedValue(true),
    canVerify: vi.fn().mockResolvedValue(true),
    canEdit: vi.fn().mockReturnValue(true),
    canDelete: vi.fn().mockReturnValue(true),
    canReadWithCtx: vi.fn().mockReturnValue(true),
    canEditWithCtx: vi.fn().mockReturnValue(true),
    canVerifyWithCtx: vi.fn().mockReturnValue(true),
  };
}

const FAKE_TX = {
  __tx: true,
  update: vi.fn().mockReturnValue({
    set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
  }),
} as never;
const fakeDb = {
  transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(FAKE_TX)),
};

async function makeService(
  repo: ReturnType<typeof repoStub>,
  auth: ReturnType<typeof authStub> = authStub(),
) {
  const module = await Test.createTestingModule({
    providers: [
      RankHistoryService,
      { provide: RankHistoryRepository, useValue: repo },
      { provide: RankHistoryAuthService, useValue: auth },
      { provide: DRIZZLE, useValue: fakeDb },
      { provide: RankRequirementsService, useValue: requirements },
    ],
  }).compile();
  return { service: module.get(RankHistoryService), auth };
}

describe('RankHistoryService — create', () => {
  let repo: ReturnType<typeof repoStub>;
  let service: RankHistoryService;

  beforeEach(async () => {
    repo = repoStub();
    repo.insert.mockResolvedValue(externalRow());
    ({ service } = await makeService(repo));
  });

  it('stamps source=external, result=pass, verified=false, recorded by actor', async () => {
    await service.create('u-subject', { rankId: UUID, date: '2024-09-01' }, user);
    expect(repo.insert).toHaveBeenCalledTimes(1);
    const insertedRow = repo.insert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(insertedRow.userId).toBe('u-subject');
    expect(insertedRow.source).toBe('external');
    expect(insertedRow.result).toBe('pass');
    expect(insertedRow.verified).toBe(false);
    expect(insertedRow.eventId).toBe(null);
    expect(insertedRow.recordedByUserId).toBe('u-actor');
  });
});

describe('RankHistoryService — update', () => {
  let repo: ReturnType<typeof repoStub>;
  let service: RankHistoryService;

  beforeEach(async () => {
    repo = repoStub();
    ({ service } = await makeService(repo));
  });

  it('404s when missing', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.update('nope', { notes: 'x' }, user)).rejects.toThrow(NotFoundException);
  });

  it('rejects event-sourced rows with SOURCE_EVENT', async () => {
    repo.findById.mockResolvedValue(eventRow());
    await expect(service.update('r-1', { notes: 'x' }, user)).rejects.toThrow(BadRequestException);
  });

  it('preserves verification when only notes change', async () => {
    repo.findById.mockResolvedValue(externalRow({ verified: true, verifiedByUserId: 'u-sys', verifiedAt: new Date() }));
    repo.update.mockResolvedValue(externalRow({ notes: 'updated', verified: true }));
    await service.update('r-1', { notes: 'updated' }, sysadmin);
    const patch = repo.update.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(patch.notes).toBe('updated');
    expect(patch.verified).toBeUndefined();
    expect(patch.verifiedByUserId).toBeUndefined();
  });

  it('clears verification when date changes on a verified row', async () => {
    repo.findById.mockResolvedValue(externalRow({ verified: true, verifiedByUserId: 'u-sys', verifiedAt: new Date(), shogoTitle: null }));
    repo.update.mockResolvedValue(externalRow({ date: '2024-10-01', verified: false }));
    await service.update('r-1', { date: '2024-10-01' }, sysadmin);
    const patch = repo.update.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(patch.verified).toBe(false);
    expect(patch.verifiedByUserId).toBe(null);
    expect(patch.verifiedAt).toBe(null);
    expect(patch.judgedSetId).toBe(null);
    expect(patch.judgedAgeGroupId).toBe(null);
  });

  it('clears verification when shogo changes on a verified row and recomputes shogo', async () => {
    repo.findById.mockResolvedValue(externalRow({ verified: true, verifiedByUserId: 'u-sys', verifiedAt: new Date(), shogoTitle: 'kyoshi' }));
    repo.update.mockResolvedValue(externalRow({ shogoTitle: 'renshi', verified: false }));
    repo.findHighestVerifiedShogo.mockResolvedValue('renshi');
    await service.update('r-1', { shogoTitle: 'renshi' }, sysadmin);
    expect(repo.findHighestVerifiedShogo).toHaveBeenCalledWith('u-subject', FAKE_TX);
  });
});

describe('RankHistoryService — delete', () => {
  let repo: ReturnType<typeof repoStub>;
  let service: RankHistoryService;

  beforeEach(async () => {
    repo = repoStub();
    ({ service } = await makeService(repo));
  });

  it('rejects event-sourced rows with SOURCE_EVENT', async () => {
    repo.findById.mockResolvedValue(eventRow());
    await expect(service.delete('r-1', sysadmin)).rejects.toThrow(BadRequestException);
  });

  it('deletes external rows', async () => {
    repo.findById.mockResolvedValue(externalRow());
    repo.delete.mockResolvedValue(true);
    await service.delete('r-1', sysadmin);
    expect(repo.delete).toHaveBeenCalledWith('r-1', FAKE_TX);
  });
});

describe('RankHistoryService — verify', () => {
  let repo: ReturnType<typeof repoStub>;
  let auth: ReturnType<typeof authStub>;
  let service: RankHistoryService;

  beforeEach(async () => {
    repo = repoStub();
    auth = authStub();
    ({ service } = await makeService(repo, auth));
  });

  it('rejects event-sourced rows with SOURCE_EVENT', async () => {
    repo.findById.mockResolvedValue(eventRow());
    await expect(service.verify('r-1', sysadmin)).rejects.toThrow(BadRequestException);
  });

  it('rejects already-verified rows with 409', async () => {
    repo.findById.mockResolvedValue(externalRow({ verified: true, verifiedByUserId: 'u-x', verifiedAt: new Date() }));
    await expect(service.verify('r-1', sysadmin)).rejects.toThrow(ConflictException);
  });

  it('rejects self-verify (recorder !== verifier)', async () => {
    repo.findById.mockResolvedValue(externalRow({ recordedByUserId: 'u-sys' }));
    await expect(service.verify('r-1', sysadmin)).rejects.toThrow(ForbiddenException);
  });

  it('rejects when auth.canVerify returns false', async () => {
    repo.findById.mockResolvedValue(externalRow({ recordedByUserId: 'u-other' }));
    auth.canVerify.mockResolvedValue(false);
    await expect(service.verify('r-1', user)).rejects.toThrow(ForbiddenException);
  });

  it('marks the row verified and recomputes shogo when the row carries one', async () => {
    repo.findById
      .mockResolvedValueOnce(externalRow({ shogoTitle: 'kyoshi', recordedByUserId: 'u-other' }))
      .mockResolvedValueOnce(externalRow({ shogoTitle: 'kyoshi', verified: true, verifiedByUserId: sysadmin.id, verifiedAt: new Date() }));
    repo.update.mockResolvedValue(externalRow({ shogoTitle: 'kyoshi', verified: true }));
    repo.findHighestVerifiedShogo.mockResolvedValue('kyoshi');

    await service.verify('r-1', sysadmin);

    const patch = repo.update.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(patch.verified).toBe(true);
    expect(patch.verifiedByUserId).toBe(sysadmin.id);
    expect(patch.verifiedAt).toBeInstanceOf(Date);
    expect(repo.findHighestVerifiedShogo).toHaveBeenCalledWith('u-subject', FAKE_TX);
  });

  it('stores which requirement the grading was judged against, for its own date', async () => {
    repo.findById.mockResolvedValue(externalRow({ recordedByUserId: 'u-other' }));
    repo.update.mockResolvedValue(externalRow({ verified: true }));

    await service.verify('r-1', sysadmin);

    const row = externalRow();
    expect(requirements.locateForUser).toHaveBeenCalledWith(row.rankId, row.userId, row.date);
    expect(repo.update.mock.calls[0]?.[1]).toMatchObject({
      judgedSetId: 'set-1',
      judgedSetName: 'STF 2024',
      judgedAgeGroupId: 'ag-1',
      judgedAgeFrom: 12,
      judgedAgeTo: 15,
      judgedAgeBasis: 'age_reached_in_grading_year',
    });
  });
});

describe('RankHistoryService — unverify', () => {
  let repo: ReturnType<typeof repoStub>;
  let auth: ReturnType<typeof authStub>;
  let service: RankHistoryService;

  beforeEach(async () => {
    repo = repoStub();
    auth = authStub();
    ({ service } = await makeService(repo, auth));
  });

  it('rejects event-sourced rows', async () => {
    repo.findById.mockResolvedValue(eventRow());
    await expect(service.unverify('r-1', sysadmin)).rejects.toThrow(BadRequestException);
  });

  it('rejects already-unverified rows with 409 ALREADY_UNVERIFIED', async () => {
    repo.findById.mockResolvedValue(externalRow({ verified: false }));
    await expect(service.unverify('r-1', sysadmin)).rejects.toThrow(ConflictException);
  });

  it('clears verification triple and recomputes shogo when the row had one', async () => {
    repo.findById.mockResolvedValueOnce(
      externalRow({ shogoTitle: 'kyoshi', verified: true, verifiedByUserId: 'u-x', verifiedAt: new Date(), recordedByUserId: 'u-other' }),
    );
    repo.update.mockResolvedValue(externalRow({ shogoTitle: 'kyoshi', verified: false }));
    await service.unverify('r-1', sysadmin);
    const patch = repo.update.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(patch.verified).toBe(false);
    expect(patch.verifiedByUserId).toBe(null);
    expect(patch.verifiedAt).toBe(null);
    expect(repo.findHighestVerifiedShogo).toHaveBeenCalledWith('u-subject', FAKE_TX);
  });
});

describe('RankHistoryService — grading-event passes', () => {
  it('registers a verified event pass with the examiner as recorder and verifier', async () => {
    const repo = repoStub();
    repo.insert.mockImplementation(async (values: Record<string, unknown>) =>
      eventRow({ ...values, id: 'r-ev' }),
    );
    repo.update.mockResolvedValue(eventRow());
    const { service } = await makeService(repo);
    const id = await service.recordEventPass(
      {
        userId: 'u-subject',
        rankId: UUID,
        date: '2027-03-14',
        eventId: 'ev-1',
        examinerUserId: 'u-examiner',
        examinerName: 'Kenji Sato',
        organisationName: 'Swedish Taido Federation',
      },
      FAKE_TX,
    );
    expect(id).toBe('r-ev');
    expect(repo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'event',
        eventId: 'ev-1',
        result: 'pass',
        recordedByUserId: 'u-examiner',
        verified: true,
        verifiedByUserId: 'u-examiner',
        examinerName: 'Kenji Sato',
      }),
      FAKE_TX,
    );
    // The same requirement snapshot as a hand verification.
    expect(repo.update).toHaveBeenCalledWith(
      'r-ev',
      expect.objectContaining({ judgedSetId: 'set-1', judgedSetName: 'STF 2024' }),
      FAKE_TX,
    );
  });

  it('removes only event rows when a result is corrected', async () => {
    const repo = repoStub();
    const { service } = await makeService(repo);
    repo.findById.mockResolvedValueOnce(eventRow({ id: 'r-ev' }));
    await service.removeEventGrading('r-ev', FAKE_TX);
    expect(repo.delete).toHaveBeenCalledWith('r-ev', FAKE_TX);
    repo.findById.mockResolvedValueOnce(externalRow({ id: 'r-ext' }));
    await service.removeEventGrading('r-ext', FAKE_TX);
    expect(repo.delete).toHaveBeenCalledTimes(1);
  });
});

describe('RankHistoryService — grade before a grading', () => {
  it('takes the latest pass on or before the date, leaving out the event’s own', async () => {
    const repo = repoStub();
    repo.listByUser.mockResolvedValue([
      externalRow({ id: 'a', rankId: 'r5', date: '2026-01-10' }),
      externalRow({ id: 'b', rankId: 'r4', date: '2026-09-01' }),
      eventRow({ id: 'c', rankId: 'r3', date: '2027-03-14', eventId: 'ev-1' }),
      externalRow({ id: 'd', rankId: 'r2', date: '2027-05-01' }),
      externalRow({ id: 'e', rankId: 'rx', date: '2026-10-01', result: 'fail' }),
    ]);
    const { service } = await makeService(repo);
    expect(await service.passedRankBefore('u-1', '2027-03-14', 'ev-1')).toBe('r4');
    expect(await service.passedRankBefore('u-1', '2025-01-01', 'ev-1')).toBeNull();
  });
});

describe('RankHistoryService — ranks held', () => {
  it('lists every rank passed to, not failed ones', async () => {
    const repo = repoStub();
    repo.listByUser.mockResolvedValue([
      externalRow({ id: 'a', rankId: 'r5' }),
      eventRow({ id: 'b', rankId: 'r4', eventId: 'ev-1' }),
      externalRow({ id: 'c', rankId: 'r3', result: 'fail' }),
    ]);
    const { service } = await makeService(repo);
    expect([...(await service.passedRankIds('u-1'))].sort()).toEqual(['r4', 'r5']);
  });
});
