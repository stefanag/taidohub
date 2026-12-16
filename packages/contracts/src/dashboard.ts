import { z } from 'zod';

/**
 * What needs the signed-in user's attention, for the dashboard's "Att
 * hantera" section. Counts and links only: no names or other personal
 * data. Each count is what the caller may open. See
 * docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md.
 */

export const ATTENTION_KINDS = [
  'joinRequests',
  'pendingOperations',
  'protocolsToApprove',
  'conditionsToFollowUp',
  'upcomingGrading',
] as const;
export const AttentionKindSchema = z.enum(ATTENTION_KINDS).meta({
  id: 'AttentionKind',
  description:
    'joinRequests: club join requests to decide. pendingOperations: changes proposed by an AI client, awaiting approval. protocolsToApprove: protocols to approve as head examiner. conditionsToFollowUp: conditions of conditional passes the caller follows up. upcomingGrading: enrolments in the next grading the caller may enrol others to.',
});
export type AttentionKind = z.infer<typeof AttentionKindSchema>;

export const AttentionItemSchema = z
  .object({
    kind: AttentionKindSchema,
    count: z.number().int().positive(),
    /** Where to handle it: an app path. */
    href: z.string(),
    /** The grading's date, for `upcomingGrading`; null otherwise. */
    date: z.iso.date().nullable(),
  })
  .meta({
    id: 'AttentionItem',
    example: {
      kind: 'protocolsToApprove',
      count: 3,
      href: '/gradings/c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e',
      date: null,
    },
  });
export type AttentionItem = z.infer<typeof AttentionItemSchema>;

export const AttentionSummarySchema = z.object({ items: z.array(AttentionItemSchema) }).meta({
  id: 'AttentionSummary',
  description:
    'The things that need the caller’s attention, in a fixed order; only those with a count.',
  example: {
    items: [
      { kind: 'joinRequests', count: 2, href: '/dashboard#join-requests', date: null },
      {
        kind: 'upcomingGrading',
        count: 12,
        href: '/gradings/c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e',
        date: '2027-02-13',
      },
    ],
  },
});
export type AttentionSummary = z.infer<typeof AttentionSummarySchema>;
