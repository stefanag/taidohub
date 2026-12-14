import { type QueryClient } from '@tanstack/react-query';

import { gradingEventKeys, type GradingEventDetail } from '@/entities/grading-event';
import {
  getGradingProtocols,
  gradingProtocolKeys,
  startGradingProtocol,
} from '@/entities/grading-protocol';
import { addDays, keep, keptSet, localToday } from '@/shared/lib/offline';

/** The kept set's id for a grading. */
export const gradingKeptId = (eventId: string) => `grading-${eventId}`;

/**
 * Whether a grading may be prepared today: the user examines it and it is
 * from the day before to the day after (offline plan, decision 5).
 */
export function canPrepare(event: GradingEventDetail, today: string = localToday()): boolean {
  return event.isExaminer && today >= addDays(event.date, -1) && today <= addDays(event.date, 1);
}

/** The enrolments the examiner records: everyone but themselves. */
export function examinedEnrolments(event: GradingEventDetail, meId: string | undefined) {
  return event.enrolments.filter((e) => e.userId !== meId);
}

/**
 * Prepares a grading for offline use (offline plan, stage 3): registers the
 * grading and its protocols to be kept on the device until three days after
 * the grading, fetches every protocol, and starts the examiner's own where
 * it has not been started yet (decided 2026-12-14), so it can be recorded
 * without a network. Reports progress; resolves with the number that failed.
 */
export async function prepareGrading(
  client: QueryClient,
  event: GradingEventDetail,
  meId: string | undefined,
  onProgress: (done: number, total: number) => void,
): Promise<number> {
  const enrolments = examinedEnrolments(event, meId);
  const id = gradingKeptId(event.id);
  const set = {
    id,
    until: addDays(event.date, 3),
    preparedAt: keptSet(id)?.preparedAt ?? null,
    queryKeys: [
      gradingEventKeys.one(event.id),
      ...enrolments.map((e) => gradingProtocolKeys.forEnrolment(e.id)),
    ],
  };
  keep(set);

  let done = 0;
  let failed = 0;
  onProgress(done, enrolments.length);
  for (const enrolment of enrolments) {
    try {
      const key = gradingProtocolKeys.forEnrolment(enrolment.id);
      const data = await client.fetchQuery({
        queryKey: key,
        queryFn: () => getGradingProtocols(enrolment.id),
        staleTime: 0,
      });
      const own = data.protocols.some((p) => p.examinerUserId === meId);
      if (data.canRecord && !own) {
        client.setQueryData(key, await startGradingProtocol(enrolment.id));
      }
    } catch {
      failed += 1;
    }
    done += 1;
    onProgress(done, enrolments.length);
  }
  if (failed === 0) keep({ ...set, preparedAt: new Date().toISOString() });
  return failed;
}
