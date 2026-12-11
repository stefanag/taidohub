import { MyMembershipSchema, type MyMembership } from '@repo/contracts/memberships';
import { z } from 'zod';

import { httpClient } from '@/shared/api';

/**
 * Network surface for the "me" module — metadata about the currently
 * authenticated user that does not belong to any other entity slice.
 *
 * - `GET /api/me/memberships` — list `(organisationId, role, organisationType)`
 *   rows for the authenticated user. The sidebar groups its entries by them
 *   (instructor, club admin, federation admin).
 *
 * Responses are parsed with Zod so the frontend cannot drift away from the
 * backend's actual response shape.
 */

const MembershipsResponseSchema = z.array(MyMembershipSchema);

export type Membership = MyMembership;

export async function getMyMemberships(): Promise<Membership[]> {
  const raw = await httpClient('/api/me/memberships');
  return MembershipsResponseSchema.parse(raw);
}
