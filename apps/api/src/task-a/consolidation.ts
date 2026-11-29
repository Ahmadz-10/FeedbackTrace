import type { AnalyzedMention } from './task-a-analysis.service.js';

export type TaskASentiment = AnalyzedMention['sentiment'];
export type TaskAFindingType = 'service_strength' | 'service_weakness' | 'mixed' | 'observation';

export interface ConsolidationInput {
  recordId: number;
  feedbackId: string;
  mention: AnalyzedMention;
}

export interface ConsolidatedMentionGroup {
  aspectCode: string;
  proposedAspectLabel: string | null;
  reasonCategory: string;
  items: ConsolidationInput[];
  feedbackIds: string[];
  sentimentDistribution: Record<TaskASentiment, number>;
  dominantSentiment: TaskASentiment;
  findingType: TaskAFindingType;
  minorityViews: Array<{ feedback_id: string; sentiment: TaskASentiment; summary: string }>;
  descriptions: string[];
}

const SENTIMENTS: TaskASentiment[] = ['positive', 'negative', 'neutral', 'mixed'];

function resolveFeedbackSentiment(items: ConsolidationInput[]): TaskASentiment {
  const sentiments = new Set(items.map((item) => item.mention.sentiment));
  // Conflicting aspect-level mentions from the same respondent represent a mixed view,
  // not multiple independent votes.
  return sentiments.size === 1 ? [...sentiments][0] : 'mixed';
}

function summaryForFeedback(items: ConsolidationInput[]): string {
  const summaries = [...new Set(items.map((item) =>
    item.mention.reasonDescription?.trim() || item.mention.reasonCategory.replaceAll('_', ' '),
  ).filter(Boolean))];
  return summaries.slice(0, 2).join('; ').slice(0, 500);
}

export function consolidateMentions(items: ConsolidationInput[]): ConsolidatedMentionGroup[] {
  const groups = new Map<string, ConsolidationInput[]>();

  for (const item of items) {
    const label = item.mention.isProposedAspect
      ? (item.mention.proposedAspectLabel ?? '').trim().toLocaleLowerCase('id')
      : null;
    // Proposed aspects all use the persisted "other" code, so their label is part of
    // the grouping identity to prevent distinct topics from collapsing together.
    const key = JSON.stringify([item.mention.aspectCode, item.mention.reasonCategory, label]);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  return [...groups.values()].map((group) => {
    const byRecord = new Map<number, ConsolidationInput[]>();
    for (const item of group) {
      const recordItems = byRecord.get(item.recordId) ?? [];
      recordItems.push(item);
      byRecord.set(item.recordId, recordItems);
    }

    const respondentViews = [...byRecord.values()].map((recordItems) => ({
      feedbackId: recordItems[0].feedbackId,
      sentiment: resolveFeedbackSentiment(recordItems),
      summary: summaryForFeedback(recordItems),
    }));
    const sentimentDistribution: Record<TaskASentiment, number> = {
      positive: 0, negative: 0, neutral: 0, mixed: 0,
    };
    for (const view of respondentViews) sentimentDistribution[view.sentiment] += 1;

    const highestCount = Math.max(...SENTIMENTS.map((sentiment) => sentimentDistribution[sentiment]));
    const leaders = SENTIMENTS.filter((sentiment) => sentimentDistribution[sentiment] === highestCount);
    const dominantSentiment: TaskASentiment = leaders.length === 1 ? leaders[0] : 'mixed';
    const findingType: TaskAFindingType = dominantSentiment === 'positive'
      ? 'service_strength'
      : dominantSentiment === 'negative'
        ? 'service_weakness'
        : dominantSentiment === 'mixed'
          ? 'mixed'
          : 'observation';

    const minorityViews = respondentViews
      .filter((view) => sentimentDistribution[view.sentiment] < highestCount)
      .map((view) => ({
        feedback_id: view.feedbackId,
        sentiment: view.sentiment,
        summary: view.summary,
      }));

    const descriptions = [...new Set(group.map((item) => item.mention.reasonDescription?.trim()).filter((value): value is string => Boolean(value)))];
    return {
      aspectCode: group[0].mention.aspectCode,
      proposedAspectLabel: group[0].mention.isProposedAspect ? group[0].mention.proposedAspectLabel ?? null : null,
      reasonCategory: group[0].mention.reasonCategory,
      items: group,
      feedbackIds: respondentViews.map((view) => view.feedbackId),
      sentimentDistribution,
      dominantSentiment,
      findingType,
      minorityViews: minorityViews.slice(0, 100),
      descriptions,
    };
  });
}

/** Prefer a proposed label over the generic persisted "other" taxonomy label. */
export function buildFindingTitle(
  group: Pick<ConsolidatedMentionGroup, 'aspectCode' | 'proposedAspectLabel' | 'reasonCategory'>,
  taxonomyAspectName?: string,
): string {
  const aspectLabel = group.proposedAspectLabel?.trim() || taxonomyAspectName || group.aspectCode;
  return aspectLabel + ': ' + group.reasonCategory.replaceAll('_', ' ');
}

/** Build a readable summary without repeating identical model descriptions. */
export function buildFindingSummary(group: Pick<ConsolidatedMentionGroup, 'reasonCategory' | 'descriptions'>): string {
  const descriptions = [...new Set(group.descriptions.map((value) => value.trim()).filter(Boolean))].slice(0, 3);
  return descriptions.join(' ') || 'Feedback mentions ' + group.reasonCategory.replaceAll('_', ' ') + '.';
}
