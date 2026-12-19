import { describe, expect, it, vi } from 'vitest';

import { GradingGuestService, hashToken } from './grading-guest.service.js';

import type { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import type { AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import type { AuditLogService } from '../audit-log/audit-log.service.js';
import type { BeltRanksService } from '../belt-catalog/belt-ranks.service.js';
import type { LegalDocumentsService } from '../legal-documents/legal-documents.service.js';
import type { OrganisationsService } from '../organisations/organisations.service.js';
import type { RankHistoryService } from '../rank-history/rank-history.service.js';
import type { GradingEventsRepository } from './grading-events.repository.js';
import type { GradingGuestMailer } from './grading-guest.mailer.js';
import type { GradingGuestRepository } from './grading-guest.repository.js';

const actor = (over: Partial<AuthenticatedUser> = {}) =>
  ({
    id: 'u-1',
    email: 'Aiko@Example.com',
    emailVerified: true,
    role: 'user',
    memberships: [],
    ...over,
  }) as unknown as AuthenticatedUser;

const event = {
  id: 'ev-1',
  organisationId: 'nf',
  date: '2099-01-01',
  status: 'published',
  enrolmentClosesOn: null,
  guestLinkToken: null,
  organisation: { nameEn: 'NF', nameSv: 'NF', nameFi: 'NF' },
};

function setup() {
  const guests = {
    transaction: vi.fn((fn: (tx: unknown) => unknown) => fn('tx')),
    setLinkToken: vi.fn(),
    findById: vi.fn(),
    transition: vi.fn().mockResolvedValue(true),
    insertGuestEnrolment: vi.fn().mockResolvedValue('enr-1'),
    claimable: vi.fn().mockResolvedValue([]),
    attach: vi.fn().mockResolvedValue(true),
    setRankHistory: vi.fn(),
    forgetContact: vi.fn(),
    eraseExpired: vi.fn().mockResolvedValue({ erased: 0, removed: 0 }),
  };
  const events = {
    findEvent: vi.fn().mockResolvedValue(event),
    eventIdsExaminedBy: vi.fn().mockResolvedValue(new Set(['ev-1'])),
  };
  const can = vi.fn().mockReturnValue(true);
  const rankHistory = {
    passedRankIds: vi.fn().mockResolvedValue(new Set<string>()),
    recordEventPass: vi.fn().mockResolvedValue('rh-1'),
  };
  const audit = { record: vi.fn() };
  const mailer = { sendDecision: vi.fn() };
  const service = new GradingGuestService(
    guests as unknown as GradingGuestRepository,
    events as unknown as GradingEventsRepository,
    {} as OrganisationsService,
    {} as BeltRanksService,
    rankHistory as unknown as RankHistoryService,
    {} as LegalDocumentsService,
    { createForUser: () => ({ can }) } as unknown as AbilityFactory,
    audit as unknown as AuditLogService,
    mailer as unknown as GradingGuestMailer,
  );
  return { service, guests, events, can, rankHistory, mailer };
}

const pendingApp = {
  id: 'app-1',
  eventId: 'ev-1',
  status: 'pending',
  rankId: 'r2',
  firstName: 'Aiko',
  lastName: 'Tanaka',
  birthDate: '2010-05-17',
  sex: 'F',
  club: { id: 'club-a', nameEn: 'Club A', nameSv: 'Club A', nameFi: 'Club A' },
  rank: {
    id: 'r2',
    systemId: 's',
    level: 2,
    nameRomaji: 'Ni',
    nameEn: '2',
    nameSv: '2',
    nameFi: '2',
  },
  heldRank: null,
  email: 'aiko@example.com',
  createdAt: new Date(),
  confirmedAt: new Date(),
  decidedAt: null,
  decidedByName: null,
  enrolmentId: null,
  resultMailFailed: false,
};

describe('GradingGuestService', () => {
  it('hashes tokens with SHA-256', () => {
    expect(hashToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('turns the link on with a fresh code only for the event’s organisers', async () => {
    const { service, guests, can } = setup();
    const { token } = await service.setLink(actor(), 'ev-1', true);
    expect(token).toMatch(/^[\w-]{40,}$/);
    expect(guests.setLinkToken).toHaveBeenCalledWith('ev-1', token, 'tx');
    can.mockReturnValue(false);
    await expect(service.setLink(actor(), 'ev-1', true)).rejects.toMatchObject({ status: 404 });
  });

  it('lets only the event’s examiners decide', async () => {
    const { service, events } = setup();
    events.eventIdsExaminedBy.mockResolvedValue(new Set());
    await expect(service.decide(actor(), 'ev-1', 'app-1', true)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('approves into an enrolment with the guest written on it, and mails the decision', async () => {
    const { service, guests, mailer } = setup();
    guests.findById.mockResolvedValue(pendingApp);
    await service.decide(actor(), 'ev-1', 'app-1', true);
    expect(guests.insertGuestEnrolment).toHaveBeenCalledWith(
      'tx',
      expect.objectContaining({
        eventId: 'ev-1',
        rankId: 'r2',
        enrolledByUserId: 'u-1',
        taidokaName: 'Aiko Tanaka',
        clubOrganisationId: 'club-a',
        clubName: 'Club A',
      }),
    );
    expect(guests.transition).toHaveBeenCalledWith(
      'app-1',
      ['pending'],
      expect.objectContaining({ status: 'approved', enrolmentId: 'enr-1' }),
      'tx',
    );
    expect(mailer.sendDecision).toHaveBeenCalledWith(pendingApp, event, true, expect.any(String));
  });

  it('refuses a second decision that lost the race (Review Focus 2)', async () => {
    const { service, guests, mailer } = setup();
    guests.findById.mockResolvedValue(pendingApp);
    guests.transition.mockResolvedValue(false);
    await expect(service.decide(actor(), 'ev-1', 'app-1', true)).rejects.toMatchObject({
      status: 409,
    });
    expect(mailer.sendDecision).not.toHaveBeenCalled();
  });

  it('does not approve onto a grading that is over', async () => {
    const { service, guests, events } = setup();
    guests.findById.mockResolvedValue(pendingApp);
    events.findEvent.mockResolvedValue({ ...event, date: '2000-01-01' });
    await expect(service.decide(actor(), 'ev-1', 'app-1', true)).rejects.toMatchObject({
      status: 400,
    });
  });

  it('lists nothing to attach for an unverified email, and looks up the lower-cased one', async () => {
    const { service, guests } = setup();
    expect(await service.claims(actor({ emailVerified: false }))).toEqual([]);
    expect(guests.claimable).not.toHaveBeenCalled();
    await service.claims(actor());
    expect(guests.claimable).toHaveBeenCalledWith('aiko@example.com');
  });

  it('attaches a pass without registering a rank the user already holds (Review Focus 3)', async () => {
    const { service, guests, rankHistory } = setup();
    guests.claimable.mockResolvedValue([
      {
        application: { id: 'app-1', eventId: 'ev-1' },
        enrolment: {
          id: 'enr-1',
          userId: null,
          result: 'pass',
          rankId: 'r2',
          twoStepRankId: 'r1',
          resultByUserId: 'examiner',
          examinerName: 'Ex',
        },
        conditionStatus: null,
        conditionResolvedBy: null,
      },
    ]);
    rankHistory.passedRankIds.mockResolvedValue(new Set(['r2']));
    await service.claim(actor(), 'app-1');
    expect(guests.attach).toHaveBeenCalledWith('tx', 'enr-1', 'u-1');
    expect(rankHistory.recordEventPass).toHaveBeenCalledOnce();
    expect(rankHistory.recordEventPass.mock.calls[0]![0]).toMatchObject({
      rankId: 'r1',
      examinerUserId: 'examiner',
    });
    expect(guests.setRankHistory).toHaveBeenCalledWith('tx', 'enr-1', {
      twoStepRankHistoryId: 'rh-1',
    });
    expect(guests.forgetContact).toHaveBeenCalledWith('tx', 'app-1');
  });

  it('erases contact details of gradings more than 12 months ago', async () => {
    const { service, guests } = setup();
    const now = new Date('2028-03-15T03:30:00Z');
    await service.eraseExpired(now);
    expect(guests.eraseExpired).toHaveBeenCalledWith('2027-03-15', now);
  });
});
