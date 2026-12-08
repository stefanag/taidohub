import { type GradingEventRank } from '@repo/contracts/grading-events';
import { type BeltRank } from '@repo/contracts/ranks';

import { type RankSummary } from './grading-events.repository.js';

/** A rank as the grading-events API shows it. */
export function toEventRank(r: BeltRank | RankSummary): GradingEventRank {
  return {
    id: r.id,
    systemId: r.systemId,
    level: r.level,
    nameRomaji: r.nameRomaji,
    nameEn: r.nameEn,
    nameSv: r.nameSv,
    nameFi: r.nameFi,
  };
}
