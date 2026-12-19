import { describe, expect, it, vi } from 'vitest';

import { GradingGuestMailer, nameIn } from './grading-guest.mailer.js';

import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import type { EmailService } from '../../infrastructure/email/email.types.js';
import type { BeltRanksService } from '../belt-catalog/belt-ranks.service.js';
import type { GradingEventsRepository } from './grading-events.repository.js';
import type { GradingGuestRepository } from './grading-guest.repository.js';

const names = (n: string) => ({ nameEn: `${n} en`, nameSv: `${n} sv`, nameFi: `${n} fi` });

function setup(enrolment: Record<string, unknown>, condition: string | null = null) {
  const guests = {
    findByEnrolment: vi.fn().mockResolvedValue({
      id: 'app-1',
      email: 'guest@example.com',
      locale: 'sv',
      rank: { id: 'r2', ...names('2 kyu') },
      resultMailedAt: null,
    }),
    update: vi.fn(),
  };
  const events = {
    findEnrolment: vi.fn().mockResolvedValue({
      id: 'e-1',
      eventId: 'ev-1',
      userId: null,
      withdrawnAt: null,
      rankId: 'r2',
      twoStepRankId: null,
      score: 80,
      result: 'pass',
      ...enrolment,
    }),
    findEvent: vi.fn().mockResolvedValue({
      id: 'ev-1',
      title: 'Spring',
      date: '2027-03-14',
      location: null,
      organisation: names('NF'),
    }),
    conditionsForEnrolments: vi
      .fn()
      .mockResolvedValue(new Map(condition ? [['e-1', { status: condition }]] : [])),
  };
  const ranks = {
    list: vi.fn().mockResolvedValue([
      { id: 'r2', ...names('2 kyu') },
      { id: 'r1', ...names('1 kyu') },
    ]),
  };
  const config = { get: () => 'https://app.example.com' };
  const email = { sendGuestGradingResult: vi.fn() };
  const mailer = new GradingGuestMailer(
    guests as unknown as GradingGuestRepository,
    events as unknown as GradingEventsRepository,
    ranks as unknown as BeltRanksService,
    config as unknown as ConfigService<Env, true>,
    email as unknown as EmailService,
  );
  return { mailer, guests, email };
}

describe('GradingGuestMailer.sendResult', () => {
  it('mails a pass in the guest’s language and records it', async () => {
    const { mailer, email, guests } = setup({});
    await mailer.sendResult('e-1');
    expect(email.sendGuestGradingResult).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'guest@example.com',
        rank: '2 kyu sv',
        score: 80,
        corrected: false,
        registerUrl: 'https://app.example.com/register',
      }),
    );
    expect(guests.update).toHaveBeenCalledWith('app-1', {
      resultMailedAt: expect.any(Date),
      resultMailFailed: false,
    });
  });

  it('names the higher rank of a two-step pass', async () => {
    const { mailer, email } = setup({ twoStepRankId: 'r1' });
    await mailer.sendResult('e-1');
    expect(email.sendGuestGradingResult.mock.calls[0]![0].rank).toBe('1 kyu sv');
  });

  it('does not mail a fail, an unresolved condition, or a member', async () => {
    for (const [enrolment, condition] of [
      [{ result: 'fail' }, null],
      [{ result: 'conditional_pass' }, 'active'],
      [{ userId: 'u-1' }, null],
    ] as const) {
      const { mailer, email } = setup(enrolment, condition);
      await mailer.sendResult('e-1');
      expect(email.sendGuestGradingResult).not.toHaveBeenCalled();
    }
  });

  it('mails a fulfilled condition', async () => {
    const { mailer, email } = setup({ result: 'conditional_pass' }, 'fulfilled');
    await mailer.sendResult('e-1');
    expect(email.sendGuestGradingResult).toHaveBeenCalledOnce();
  });

  it('marks a failed send so it can be retried, without throwing', async () => {
    const { mailer, email, guests } = setup({});
    email.sendGuestGradingResult.mockRejectedValue(new Error('smtp down'));
    await expect(mailer.sendResult('e-1')).resolves.toBeUndefined();
    expect(guests.update).toHaveBeenCalledWith('app-1', { resultMailFailed: true });
  });
});

describe('nameIn', () => {
  it('falls back to English', () => {
    expect(nameIn(names('x'), 'de')).toBe('x en');
    expect(nameIn(names('x'), 'fi')).toBe('x fi');
  });
});
