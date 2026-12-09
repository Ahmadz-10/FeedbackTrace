import { aggregateFindingGroup } from './finding-aggregator.js';
import type { ConsolidationInput } from './finding-grouper.js';
import { groupVerifiedMentions } from './finding-grouper.js';
import { preserveAspectMinorityViews } from './minority-preserver.js';

export type { ConsolidationInput } from './finding-grouper.js';
export type {
  ConsolidatedMentionGroup,
  StudentFeedbackIntelligenceFindingType,
  StudentFeedbackIntelligenceSentiment,
} from './finding-aggregator.js';
export { buildFindingSummary, buildFindingTitle } from './finding-summarizer.js';

/** Deterministic grouping, respondent-level aggregation, then cross-group dissent preservation. */
export function consolidateMentions(items: ConsolidationInput[]) {
  const groups = groupVerifiedMentions(items).map(aggregateFindingGroup);
  return preserveAspectMinorityViews(groups);
}
