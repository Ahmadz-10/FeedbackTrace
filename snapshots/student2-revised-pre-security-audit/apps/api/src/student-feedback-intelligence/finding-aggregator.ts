import type { ConsolidationInput } from './finding-grouper.js';

export type StudentFeedbackIntelligenceSentiment = 'positive' | 'negative' | 'neutral' | 'mixed';
export type StudentFeedbackIntelligenceFindingType = 'service_strength' | 'service_weakness' | 'mixed' | 'observation';

export interface ConsolidatedMentionGroup {
  aspectCode: string;
  proposedAspectLabel: string | null;
  reasonType: ConsolidationInput['mention']['reasonType'];
  reasonCategory: string;
  items: ConsolidationInput[];
  feedbackIds: string[];
  sentimentDistribution: Record<StudentFeedbackIntelligenceSentiment, number>;
  dominantSentiment: StudentFeedbackIntelligenceSentiment;
  findingType: StudentFeedbackIntelligenceFindingType;
  minorityViews: Array<{ feedback_id: string; sentiment: StudentFeedbackIntelligenceSentiment; summary: string }>;
  descriptions: string[];
}

export interface RespondentView {
  feedbackId: string;
  sentiment: StudentFeedbackIntelligenceSentiment;
  summary: string;
}

const SENTIMENTS: StudentFeedbackIntelligenceSentiment[] = ['positive', 'negative', 'neutral', 'mixed'];

export function resolveRespondentSentiment(items: readonly ConsolidationInput[]): StudentFeedbackIntelligenceSentiment {
  const sentiments = new Set(items.map((item) => item.mention.sentiment));
  return sentiments.size === 1 ? [...sentiments][0] : 'mixed';
}

/** Summarize only exact, verified evidence rather than an unverified model description. */
export function summarizeVerifiedEvidence(items: readonly ConsolidationInput[]): string {
  const quotes = [...new Set(items.flatMap((item) =>
    item.mention.evidence
      .filter((evidence) => evidence.status === 'valid')
      .map((evidence) => evidence.quote.trim())
      .filter(Boolean),
  ))].slice(0, 2);
  return quotes.join(' … ').slice(0, 500);
}

function toFindingType(sentiment: StudentFeedbackIntelligenceSentiment): StudentFeedbackIntelligenceFindingType {
  if (sentiment === 'positive') return 'service_strength';
  if (sentiment === 'negative') return 'service_weakness';
  if (sentiment === 'mixed') return 'mixed';
  return 'observation';
}

export function aggregateFindingGroup(items: ConsolidationInput[]): ConsolidatedMentionGroup {
  if (!items.length) throw new Error('Cannot aggregate an empty finding group.');

  const byRecord = new Map<number, ConsolidationInput[]>();
  for (const item of items) {
    const recordItems = byRecord.get(item.recordId) ?? [];
    recordItems.push(item);
    byRecord.set(item.recordId, recordItems);
  }

  const respondentViews: RespondentView[] = [...byRecord.values()]
    .map((recordItems) => ({
      feedbackId: recordItems[0].feedbackId,
      sentiment: resolveRespondentSentiment(recordItems),
      summary: summarizeVerifiedEvidence(recordItems),
    }))
    .sort((left, right) => left.feedbackId.localeCompare(right.feedbackId));

  const sentimentDistribution: Record<StudentFeedbackIntelligenceSentiment, number> = {
    positive: 0, negative: 0, neutral: 0, mixed: 0,
  };
  for (const view of respondentViews) sentimentDistribution[view.sentiment] += 1;

  const highestCount = Math.max(...SENTIMENTS.map((sentiment) => sentimentDistribution[sentiment]));
  const leaders = SENTIMENTS.filter((sentiment) => sentimentDistribution[sentiment] === highestCount);
  const dominantSentiment: StudentFeedbackIntelligenceSentiment = leaders.length === 1 ? leaders[0] : 'mixed';
  const minorityViews = leaders.length === 1
    ? respondentViews
        .filter((view) => view.sentiment !== dominantSentiment)
        .map((view) => ({
          feedback_id: view.feedbackId,
          sentiment: view.sentiment,
          summary: view.summary,
        }))
    : [];

  const descriptions = [...new Set(items
    .map((item) => item.mention.reasonDescription?.trim())
    .filter((value): value is string => Boolean(value)))];

  return {
    aspectCode: items[0].mention.aspectCode,
    proposedAspectLabel: items[0].mention.isProposedAspect ? items[0].mention.proposedAspectLabel ?? null : null,
    reasonType: items[0].mention.reasonType,
    reasonCategory: items[0].mention.reasonCategory,
    items,
    feedbackIds: respondentViews.map((view) => view.feedbackId),
    sentimentDistribution,
    dominantSentiment,
    findingType: toFindingType(dominantSentiment),
    minorityViews: minorityViews.slice(0, 100),
    descriptions,
  };
}
