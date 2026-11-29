import { describe, expect, it } from 'vitest';
import { consolidateMentions, type ConsolidationInput } from './consolidation.js';
import type { AnalyzedMention } from './task-a-analysis.service.js';

function input(recordId: number, feedbackId: string, sentiment: AnalyzedMention['sentiment'], overrides: Partial<AnalyzedMention> = {}): ConsolidationInput {
  return {
    recordId, feedbackId,
    mention: {
      aspectCode: 'service_speed',
      isProposedAspect: false,
      sentiment,
      reasonType: sentiment === 'positive' ? 'satisfaction_driver' : sentiment === 'neutral' ? 'neutral_observation' : 'dissatisfaction_driver',
      reasonCategory: 'long_waiting_time',
      reasonDescription: sentiment + ' feedback',
      evidence: [],
      ...overrides,
    },
  };
}

describe('Task A finding consolidation', () => {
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
  });

  it('preserves a respondent with contradictory mentions as one mixed view', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'positive'),
      input(1, 'F-1', 'negative'),
      input(2, 'F-2', 'negative'),
    ]);
    expect(groups[0].sentimentDistribution).toEqual({ positive: 0, negative: 1, neutral: 0, mixed: 1 });
    expect(groups[0].findingType).toBe('mixed');
    expect(groups[0].minorityViews).toEqual([]);
  });

  it('keeps proposed aspect labels separate even though both persist as other', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'negative', { aspectCode: 'other', isProposedAspect: true, proposedAspectLabel: 'Campus parking' }),
      input(2, 'F-2', 'negative', { aspectCode: 'other', isProposedAspect: true, proposedAspectLabel: 'Library hours' }),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups.map((group) => group.proposedAspectLabel)).toEqual(['Campus parking', 'Library hours']);
  });

  it('marks tied sentiment distributions as mixed rather than arbitrarily selecting one', () => {
    const groups = consolidateMentions([input(1, 'F-1', 'positive'), input(2, 'F-2', 'negative')]);
    expect(groups[0].dominantSentiment).toBe('mixed');
    expect(groups[0].findingType).toBe('mixed');
  });

  it('retains lower-frequency minority feedback with a concise source description', () => {
    const groups = consolidateMentions([
      input(1, 'F-1', 'negative'), input(2, 'F-2', 'negative'),
      input(3, 'F-3', 'negative'), input(4, 'F-4', 'positive'),
    ]);
    expect(groups[0].minorityViews).toEqual([{ feedback_id: 'F-4', sentiment: 'positive', summary: 'positive feedback' }]);
  });
  it('uses proposed aspect labels instead of the generic other taxonomy title', async () => {
    const { buildFindingTitle, buildFindingSummary } = await import('./consolidation.js');
    const group = {
      aspectCode: 'other',
      proposedAspectLabel: 'Campus parking',
      reasonCategory: 'limited_availability',
      descriptions: ['Parking spaces are limited.', 'Parking spaces are limited.'],
    };
    expect(buildFindingTitle(group, 'Other')).toBe('Campus parking: limited availability');
    expect(buildFindingSummary(group)).toBe('Parking spaces are limited.');
  });

});
