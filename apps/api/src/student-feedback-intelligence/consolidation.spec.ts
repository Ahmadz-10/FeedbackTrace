import { describe, expect, it } from 'vitest';
import { consolidateMentions, type ConsolidationInput } from './consolidation.js';
import type { AnalyzedMention } from './student-feedback-intelligence-analysis.service.js';

function input(recordId: number, feedbackId: string, sentiment: AnalyzedMention['sentiment'], overrides: Partial<AnalyzedMention> = {}): ConsolidationInput {
  const quote = sentiment + ' evidence';
  return {
    recordId, feedbackId,
    mention: {
      aspectCode: 'service_speed',
      isProposedAspect: false,
      sentiment,
      reasonType: sentiment === 'positive' ? 'satisfaction_driver' : sentiment === 'neutral' ? 'neutral_observation' : 'dissatisfaction_driver',
      reasonCategory: 'long_waiting_time',
      reasonDescription: sentiment + ' model description',
      evidence: [{ quote, startChar: 0, endChar: quote.length, status: 'valid' }],
      ...overrides,
    },
  };
}

describe('Student 2 finding consolidation', () => {
  it('counts each feedback respondent once even when multiple mentions exist', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'negative'),
      input(1, 'F-1', 'negative', { reasonDescription: 'The same respondent repeated the issue.' }),
      input(2, 'F-2', 'negative'),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].feedbackIds).toEqual(['F-1', 'F-2']);
    expect(groups[0].sentimentDistribution).toEqual({ positive: 0, negative: 2, neutral: 0, mixed: 0 });
    expect(groups[0].items).toHaveLength(3);
    expect(groups[0].findingType).toBe('service_weakness');
    expect(groups[0].reasonType).toBe('dissatisfaction_driver');
  });

  it('uses reason type as part of the grouping identity while preserving respondent-level dissent', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'positive'),
      input(1, 'F-1', 'negative'),
      input(2, 'F-2', 'negative'),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups.map((group) => group.reasonType).sort()).toEqual(['dissatisfaction_driver', 'satisfaction_driver']);
    expect(groups.every((group) => group.feedbackIds.includes('F-1'))).toBe(true);
  });

  it('keeps proposed aspect labels separate even though both persist as other', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'negative', { aspectCode: 'other', isProposedAspect: true, proposedAspectLabel: 'Campus parking' }),
      input(2, 'F-2', 'negative', { aspectCode: 'other', isProposedAspect: true, proposedAspectLabel: 'Library hours' }),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups.map((group) => group.proposedAspectLabel).sort()).toEqual(['Campus parking', 'Library hours']);
  });

  it('marks tied sentiment distributions within a reason group as mixed', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'positive', { reasonType: 'dissatisfaction_driver' }),
      input(2, 'F-2', 'negative'),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].dominantSentiment).toBe('mixed');
    expect(groups[0].findingType).toBe('mixed');
  });

  it('preserves a lower-frequency positive viewpoint across separate reason groups', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'negative'), input(2, 'F-2', 'negative'),
      input(3, 'F-3', 'negative'), input(4, 'F-4', 'positive'),
    ]);
    const negativeGroup = groups.find((group) => group.reasonType === 'dissatisfaction_driver');
    expect(negativeGroup?.minorityViews).toEqual([
      { feedback_id: 'F-4', sentiment: 'positive', summary: 'positive evidence' },
    ]);
    expect(groups.find((group) => group.reasonType === 'satisfaction_driver')?.feedbackIds).toEqual(['F-4']);
  });

  it('does not create groups from mentions without verified evidence', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'negative', { evidence: [{ quote: 'fabricated', startChar: null, endChar: null, status: 'invalid' }] }),
    ]);
    expect(groups).toHaveLength(0);
  });

  it('uses proposed labels in titles and exact evidence rather than model summaries', async () => {
    const { buildFindingTitle, buildFindingSummary } = await import('./consolidation.js');
    const groups = consolidateMentions([
      input(1, 'F-1', 'negative', {
        aspectCode: 'other',
        isProposedAspect: true,
        proposedAspectLabel: 'Campus parking',
        reasonCategory: 'limited_availability',
        reasonDescription: 'Parking spaces are limited.',
      }),
    ]);
    expect(buildFindingTitle(groups[0], 'Other')).toBe('Campus parking: limited availability');
    expect(buildFindingSummary(groups[0])).toBe('Supporting feedback: “negative evidence”');
    expect(buildFindingSummary(groups[0])).not.toContain('Parking spaces are limited.');
  });

  it('groups paraphrased comments when their reviewed taxonomy identity matches', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'negative', { reasonCategory: 'long_waiting_time', evidence: [{ quote: 'Menunggu terlalu lama', startChar: 0, endChar: 22, status: 'valid' }] }),
      input(2, 'F-2', 'negative', { reasonCategory: 'long_waiting_time', evidence: [{ quote: 'Antrean tidak kunjung bergerak', startChar: 0, endChar: 30, status: 'valid' }] }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].feedbackIds).toEqual(['F-1', 'F-2']);
    expect(groups[0].feedbackIds.length).toBe(2);
  });

  it('keeps similar-looking issues separate when their reason categories differ', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'negative', { reasonCategory: 'long_waiting_time' }),
      input(2, 'F-2', 'negative', { reasonCategory: 'slow_or_no_response' }),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups.map((group) => group.reasonCategory).sort()).toEqual(['long_waiting_time', 'slow_or_no_response']);
  });

  it('collapses contradictory mentions from one feedback record to one mixed respondent view', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'positive', { reasonType: 'dissatisfaction_driver' }),
      input(1, 'F-1', 'negative', { reasonType: 'dissatisfaction_driver' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].feedbackIds).toEqual(['F-1']);
    expect(groups[0].sentimentDistribution).toEqual({ positive: 0, negative: 0, neutral: 0, mixed: 1 });
    expect(groups[0].dominantSentiment).toBe('mixed');
  });


});
