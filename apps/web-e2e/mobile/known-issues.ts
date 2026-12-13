import { type MobileIssue } from '../fixtures/mobile.js';

/**
 * What each page still gets wrong on a phone, per project (screen width).
 * The test fails when a page has a problem that is not listed here, and also
 * when a listed problem is gone: then remove it from the list. Each stage of
 * docs/superpowers/plans/2026-12-13-mobile-layout.md shortens the list; it is
 * empty when the plan is done. Never add an entry to make a new page pass.
 * The entries follow CI, where the desktop tests run first and leave passed
 * gradings behind; a local run against other data can differ.
 */
export const KNOWN_ISSUES: Record<'mobile-390' | 'mobile-320', Record<string, MobileIssue[]>> = {
  'mobile-390': {
    '/gradings/:eventId': ['overflow'],
  },
  'mobile-320': {
    '/gradings/:eventId': ['overflow'],
  },
};
