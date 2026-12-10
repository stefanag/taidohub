import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AppAbility } from '../../infrastructure/ability/ability.types.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { type AuditLogService } from '../audit-log/audit-log.service.js';

import { GradingEventsAbilityRules } from './grading-events.abilities.js';
import { type GradingEventsService, type ProtocolAccess } from './grading-events.service.js';
import {
  type GradingProtocolsRepository,
  type ProtocolRow,
} from './grading-protocols.repository.js';
import { GradingProtocolsService } from './grading-protocols.service.js';

const actor: AuthenticatedUser = {
  id: 'ex1',
  email: 'ex1@example.com',
  emailVerified: true,
  name: 'Examiner One',
  image: null,
  role: 'user',
  locale: 'en',
  deactivatedAt: null,
  memberships: [],
};

const RANK = {
  id: 'r1',
  systemId: 's1',
  level: 3,
  nameRomaji: 'Sankyu',
  nameEn: '3rd kyu',
  nameSv: '3:e kyu',
  nameFi: '3. kyu',
};

function access(over: Partial<ProtocolAccess> = {}): ProtocolAccess {
  return {
    event: { id: 'ev1', date: '2027-03-14', organisationId: 'club' },
    enrolment: {
      id: 'en1',
      userId: 'stud',
      userName: 'Aiko',
      club: null,
      rank: RANK,
      protocolForm: 'tai_in',
      protocolFormVersion: 'honin-2024.1',
    },
    heldRank: null,
    defaultForm: 'tai_in',
    recordDenial: null,
    isExaminer: true,
    isHead: true,
    canReadAll: true,
    isSysadmin: false,
    ...over,
  };
}

function protocol(over: Partial<ProtocolRow> = {}): ProtocolRow {
  return {
    id: 'p1',
    enrolmentId: 'en1',
    examinerUserId: 'ex1',
    examinerName: 'Examiner One',
    isHead: true,
    technicalScore: 100,
    writtenScore: null,
    goodPoints: null,
    badPoints: null,
    generalComment: null,
    notes: {},
    lockedAt: null,
    approvedAt: null,
    createdAt: new Date('2027-03-14T10:00:00Z'),
    updatedAt: new Date('2027-03-14T10:00:00Z'),
    marks: [],
    ...over,
  };
}

function setup(acc: ProtocolAccess = access(), row: ProtocolRow = protocol()) {
  const repo = {
    transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn('tx')),
    findById: vi.fn().mockResolvedValue(row),
    listForEnrolment: vi.fn().mockResolvedValue([row]),
    findOrCreate: vi.fn().mockResolvedValue({ id: 'p1', created: true }),
    markCountForEnrolment: vi.fn().mockResolvedValue(0),
    setEnrolmentForm: vi.fn(),
    setMark: vi.fn(),
    clearMark: vi.fn(),
    update: vi.fn(),
    approve: vi.fn(),
  };
  const events = { protocolAccess: vi.fn().mockResolvedValue(acc) };
  const abilities = {
    createForUser: (user: AuthenticatedUser) => {
      const builder = new AbilityBuilder<AppAbility>(createMongoAbility);
      new GradingEventsAbilityRules().contributeTo(builder, user);
      return builder.build({
        detectSubjectType: (s) =>
          (s as { __caslSubjectType__: string }).__caslSubjectType__ as never,
      });
    },
  };
  const audit = { record: vi.fn() };
  const service = new GradingProtocolsService(
    repo as unknown as GradingProtocolsRepository,
    events as unknown as GradingEventsService,
    abilities as unknown as AbilityFactory,
    audit as unknown as AuditLogService,
  );
  return { service, repo, events, audit };
}

describe('GradingProtocolsService', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it('marks a fault as 1 point and stores the new technical score', async () => {
    s.repo.findById.mockResolvedValueOnce(protocol()).mockResolvedValueOnce(
      protocol({
        marks: [
          {
            protocolId: 'p1',
            checkpointKey: 'kiso.rei.shui',
            points: 1,
            copiedFromProtocolId: null,
            markedAt: new Date(),
          },
        ],
      }),
    );
    const score = await s.service.mark(actor, 'p1', 'kiso.rei.shui', 2);
    expect(s.repo.setMark).toHaveBeenCalledWith('tx', 'p1', 'kiso.rei.shui', 1, null);
    expect(score).toMatchObject({ technical: 99, faults: 1 });
    expect(s.repo.update).toHaveBeenCalledWith('tx', 'p1', { technicalScore: 99 });
  });

  it('takes 1–2 points on a -mei breathing method', async () => {
    s = setup(access({ enrolment: { ...access().enrolment, protocolForm: 'mei' } }));
    await s.service.mark(actor, 'p1', 'taiki.kyuho.muki_yutai', 5);
    expect(s.repo.setMark).toHaveBeenCalledWith('tx', 'p1', 'taiki.kyuho.muki_yutai', 2, null);
  });

  it('refuses a check point that is not on the form', async () => {
    await expect(s.service.mark(actor, 'p1', 'taiki.kyuho.muki_yutai', 1)).rejects.toThrow(
      BadRequestException,
    );
    expect(s.repo.setMark).not.toHaveBeenCalled();
  });

  it('lets only its examiner change a protocol, and not once it is done', async () => {
    s = setup(access(), protocol({ examinerUserId: 'other' }));
    await expect(s.service.mark(actor, 'p1', 'kiso.rei.shui', 1)).rejects.toThrow(
      ForbiddenException,
    );
    s = setup(access(), protocol({ lockedAt: new Date() }));
    await expect(s.service.clearMark(actor, 'p1', 'kiso.rei.shui')).rejects.toThrow(
      ConflictException,
    );
  });

  it('refuses recording when the caller may not record', async () => {
    s = setup(access({ recordDenial: 'CANNOT_GRADE_SELF' }));
    await expect(s.service.create(actor, 'en1')).rejects.toThrow(ForbiddenException);
    s = setup(access({ recordDenial: 'RESULT_BEFORE_GRADING_DATE' }));
    await expect(s.service.mark(actor, 'p1', 'kiso.rei.shui', 1)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('fixes the enrolment’s form with the first protocol, from the rank’s default', async () => {
    s = setup(
      access({
        defaultForm: 'sei',
        enrolment: { ...access().enrolment, protocolForm: null, protocolFormVersion: null },
      }),
    );
    await s.service.create(actor, 'en1');
    expect(s.repo.setEnrolmentForm).toHaveBeenCalledWith('tx', 'en1', 'sei', 'honin-2024.1');
    expect(s.audit.record).toHaveBeenCalledTimes(1);
  });

  it('lets only the head examiner change the form, and only before any mark', async () => {
    s = setup(access({ isHead: false }));
    await expect(s.service.setForm(actor, 'en1', { form: 'mei' })).rejects.toThrow(
      ForbiddenException,
    );
    s = setup();
    s.repo.markCountForEnrolment.mockResolvedValue(3);
    await expect(s.service.setForm(actor, 'en1', { form: 'mei' })).rejects.toThrow(
      ConflictException,
    );
    s.repo.markCountForEnrolment.mockResolvedValue(0);
    await s.service.setForm(actor, 'en1', { form: 'mei' });
    expect(s.repo.setEnrolmentForm).toHaveBeenCalledWith('tx', 'en1', 'mei', 'honin-2024.1');
  });

  it('merges notes by item or section key and refuses unknown keys', async () => {
    s = setup(access(), protocol({ notes: { 'kiso.rei': 'old', kihon: 'keep' } }));
    await s.service.update(actor, 'p1', {
      notes: { 'kiso.rei': '', 'kiso.kamae': 'Elbows out' },
      goodPoints: '',
      writtenScore: 88,
    });
    expect(s.repo.update).toHaveBeenCalledWith('tx', 'p1', {
      notes: { kihon: 'keep', 'kiso.kamae': 'Elbows out' },
      goodPoints: null,
      writtenScore: 88,
    });
    await expect(
      s.service.update(actor, 'p1', { notes: { 'kiso.rei.shui': 'x' } }),
    ).rejects.toThrow(BadRequestException);
  });

  it('shows the taidoka only the approved protocol', async () => {
    const draft = protocol();
    const approved = protocol({ id: 'p2', examinerUserId: 'ex2', approvedAt: new Date() });
    s = setup(access({ canReadAll: false, isExaminer: false, recordDenial: 'NOT_EVENT_EXAMINER' }));
    s.repo.listForEnrolment.mockResolvedValue([draft, approved]);
    const res = await s.service.list({ ...actor, id: 'stud' }, 'en1');
    expect(res.protocols.map((p) => p.id)).toEqual(['p2']);
    expect(res.canRecord).toBe(false);
    expect(res.protocols[0]?.canEdit).toBe(false);
  });

  it('takes a mark over only from another protocol of the same enrolment', async () => {
    const other = protocol({ id: 'p2', examinerUserId: 'ex2', isHead: false });
    s.repo.findById.mockImplementation(async (id: string) =>
      id === 'p2' ? other : id === 'px' ? protocol({ id: 'px', enrolmentId: 'en9' }) : protocol(),
    );
    await s.service.mark(actor, 'p1', 'kiso.rei.shui', 1, 'p2');
    expect(s.repo.setMark).toHaveBeenCalledWith('tx', 'p1', 'kiso.rei.shui', 1, 'p2');
    await expect(s.service.mark(actor, 'p1', 'kiso.rei.shui', 1, 'px')).rejects.toThrow(
      BadRequestException,
    );
    await expect(s.service.mark(actor, 'p1', 'kiso.rei.shui', 1, 'p1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('lets the head examiner approve their own protocol once, locking the others', async () => {
    const res = await s.service.list(actor, 'en1');
    expect(res).toMatchObject({ isHead: true, canApprove: true, approvedProtocolId: null });
    await s.service.approve(actor, 'p1');
    expect(s.repo.approve).toHaveBeenCalledWith('tx', 'en1', 'p1');

    s.repo.listForEnrolment.mockResolvedValue([protocol({ approvedAt: new Date() })]);
    await expect(s.service.approve(actor, 'p1')).rejects.toThrow(ConflictException);
    expect((await s.service.list(actor, 'en1')).canApprove).toBe(false);
  });

  it('refuses approval by anyone but the head examiner, or of another’s protocol', async () => {
    s = setup(access({ isHead: false }));
    await expect(s.service.approve(actor, 'p1')).rejects.toThrow(ForbiddenException);
    expect((await s.service.list(actor, 'en1')).canApprove).toBe(false);
    s = setup(access(), protocol({ examinerUserId: 'ex2' }));
    await expect(s.service.approve(actor, 'p1')).rejects.toThrow(ForbiddenException);
    expect(s.repo.approve).not.toHaveBeenCalled();
  });
});
