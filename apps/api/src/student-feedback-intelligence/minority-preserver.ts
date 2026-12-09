import {
  resolveRespondentSentiment,
  summarizeVerifiedEvidence,
  type ConsolidatedMentionGroup,
  type RespondentView,
  type StudentFeedbackIntelligenceSentiment,
} from './finding-aggregator.js';
import type { ConsolidationInput } from './finding-grouper.js';

function aspectKey(item: ConsolidationInput): string {
  const label = item.mention.isProposedAspect
    ? (item.mention.proposedAspectLabel ?? '').normalize('NFC').trim().toLocaleLowerCase('id')
    : null;
  return JSON.stringify([item.mention.aspectCode, label]);
}

function aspectRespondents(groups: readonly ConsolidatedMentionGroup[]): Map<string, RespondentView[]> {
  const aspects = new Map<string, Map<number, ConsolidationInput[]>>();
  for (const group of groups) {
    for (const item of group.items) {
      const key = aspectKey(item);
      const respondents = aspects.get(key) ?? new Map<number, ConsolidationInput[]>();
      const recordItems = respondents.get(item.recordId) ?? [];
      recordItems.push(item);
      respondents.set(item.recordId, recordItems);
      aspects.set(key, respondents);
    }
  }

  const result = new Map<string, RespondentView[]>();
  for (const [key, respondents] of aspects) {
    const views = [...respondents.values()].map((items) => ({
      feedbackId: items[0].feedbackId,
      sentiment: resolveRespondentSentiment(items),
      summary: summarizeVerifiedEvidence(items),
    })).sort((left, right) => left.feedbackId.localeCompare(right.feedbackId));
    result.set(key, views);
  }
  return result;
}

/**
 * Adds dissenting evidence from other reason groups under the same aspect.
 * The primary finding groups remain separate and single-response views are retained.
 */
export function preserveAspectMinorityViews(groups: ConsolidatedMentionGroup[]): ConsolidatedMentionGroup[] {
  const byAspect = aspectRespondents(groups);

  return groups.map((group) => {
    const first = group.items[0];
    const allViews = byAspect.get(aspectKey(first)) ?? [];
    const counts: Record<StudentFeedbackIntelligenceSentiment, number> = {
      positive: 0, negative: 0, neutral: 0, mixed: 0,
    };
    for (const view of allViews) counts[view.sentiment] += 1;
    const highestCount = Math.max(...Object.values(counts));
    const leaders = (Object.keys(counts) as StudentFeedbackIntelligenceSentiment[]).filter((sentiment) => counts[sentiment] === highestCount);

    // Equal distributions do not justify labelling either side a minority.
    if (leaders.length !== 1) return group;

    const inFinding = new Set(group.feedbackIds);
    const crossGroupMinority = allViews
      .filter((view) => !inFinding.has(view.feedbackId) && counts[view.sentiment] < highestCount)
      .map((view) => ({
        feedback_id: view.feedbackId,
        sentiment: view.sentiment,
        summary: view.summary,
      }));

    const existing = new Map(group.minorityViews.map((view) => [view.feedback_id, view]));
    for (const view of crossGroupMinority) existing.set(view.feedback_id, view);

    return { ...group, minorityViews: [...existing.values()].slice(0, 100) };
  });
}
