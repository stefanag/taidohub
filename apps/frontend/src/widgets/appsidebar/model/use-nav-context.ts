import { useContext } from 'react';

import { type NavContext } from '../lib/nav-groups.js';

import { useMyExaminerAppointmentsQuery } from '@/entities/grading-event';
import { useMyMembershipsQuery } from '@/entities/me';
import { AbilityContext } from '@/shared/lib/casl';
import { useFeatureFlag } from '@/shared/lib/feature-flags';

/**
 * What the signed-in user is, as far as the navigation needs to know: the
 * sidebar's groups and the guided tours both follow it.
 */
export function useNavContext(): NavContext {
  const ability = useContext(AbilityContext);
  const trainingLog = useFeatureFlag('training-log');
  const selfTest = useFeatureFlag('self-test');
  const gradings = useFeatureFlag('grading-events');
  const { data: appointments = [] } = useMyExaminerAppointmentsQuery({ enabled: gradings });
  // Org-scoped roles come from /api/me/memberships; the session carries only
  // the global role (sysadmin), which the CASL ability models as `manage all`.
  const { data: memberships = [] } = useMyMembershipsQuery();

  return {
    isSysadmin: ability?.can('manage', 'all') === true,
    isInstructor: memberships.some((m) => m.role === 'instructor'),
    isExaminer: appointments.length > 0,
    isClubAdmin: memberships.some((m) => m.role === 'orgadmin' && m.organisationType === 'club'),
    isFederationAdmin: memberships.some(
      (m) => m.role === 'orgadmin' && m.organisationType !== 'club',
    ),
    flags: { trainingLog, selfTest, gradings },
  };
}
