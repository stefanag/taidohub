import { describe, expect, it } from 'vitest';

import {
  renderGuestEnrolmentConfirmEmail,
  renderGuestEnrolmentDecisionEmail,
  renderGuestGradingResultEmail,
} from './guest-grading.template.js';

const event = {
  title: 'Spring grading',
  date: '2027-03-14',
  location: 'Stockholm',
  organiser: 'Stockholm Taido',
};

describe('guest grading emails', () => {
  for (const locale of ['en', 'sv', 'fi']) {
    it(`asks to confirm with both links for locale=${locale}`, () => {
      const out = renderGuestEnrolmentConfirmEmail({
        to: 'a@b.c',
        locale,
        event,
        rank: '5 kyu',
        confirmUrl: 'https://x/confirm?token=c',
        manageUrl: 'https://x/manage/m',
      });
      expect(out.subject.length).toBeGreaterThan(0);
      expect(out.body).toContain('https://x/confirm?token=c');
      expect(out.body).toContain('https://x/manage/m');
      expect(out.body).toContain('Spring grading, 2027-03-14, Stockholm (Stockholm Taido)');
    });

    it(`tells an approval and a refusal apart for locale=${locale}`, () => {
      const args = { to: 'a@b.c', locale, event, rank: '5 kyu', manageUrl: 'https://x/m' };
      const yes = renderGuestEnrolmentDecisionEmail({ ...args, approved: true });
      const no = renderGuestEnrolmentDecisionEmail({ ...args, approved: false });
      expect(yes.subject).not.toBe(no.subject);
      expect(yes.body).toContain('https://x/m');
    });

    it(`gives the rank and score, and says when corrected, for locale=${locale}`, () => {
      const args = {
        to: 'a@b.c',
        locale,
        event,
        rank: '4 kyu',
        score: 87,
        registerUrl: 'https://x/register',
      };
      const first = renderGuestGradingResultEmail({ ...args, corrected: false });
      const again = renderGuestGradingResultEmail({ ...args, corrected: true });
      expect(first.body).toContain('4 kyu');
      expect(first.body).toContain('87');
      expect(first.body).toContain('https://x/register');
      expect(again.subject).not.toBe(first.subject);
    });
  }

  it('names a grading without a title and leaves out a missing score', () => {
    const out = renderGuestGradingResultEmail({
      to: 'a@b.c',
      locale: 'sv',
      event: { ...event, title: null, location: null },
      rank: '4 kyu',
      score: null,
      corrected: false,
      registerUrl: 'https://x/register',
    });
    expect(out.body).toContain('Gradering, 2027-03-14 (Stockholm Taido)');
    expect(out.body).not.toContain('Poäng');
  });
});
