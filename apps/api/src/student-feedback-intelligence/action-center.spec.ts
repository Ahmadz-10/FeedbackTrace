import { describe, expect, it } from 'vitest';
import { buildActionCenterItems, buildActionCenterNarrative } from './action-center.js';

describe('Student 2 action center', () => {
  it('keeps a single-response finding visible as a minority finding', () => {
    const [item] = buildActionCenterItems([{
      findingCode: 'FND-MIN-1',
      issueTitle: 'Hambatan akses fasilitas',
      issueSummary: 'A student reports an access barrier.',
      aspectCode: 'campus_facilities',
      reasonCategory: 'accessibility_barrier',
      findingType: 'service_weakness',
      reviewStatus: 'approved',
      uniqueFeedbackCount: 1,
      mentionCount: 1,
      sentimentDistribution: { negative: 1 },
      minorityViews: [],
      singleFeedbackSupport: true,
      feedbackLinks: [{
        feedbackRecord: {
          feedbackId: 'F-1',
          analysis: { aspectMentions: [{ aspectCode: 'campus_facilities', evidence: [{ quote: 'A ramp is unavailable.', status: 'valid' }] }] },
        },
      }],
    }]);

    expect(item).toMatchObject({
      findingCode: 'FND-MIN-1',
      minorityFinding: true,
      decision: 'minority_review',
      sourceFeedbackIds: ['F-1'],
      evidenceQuotes: ['A ramp is unavailable.'],
    });
    expect(item.suggestedActions.some((action) => action.toLowerCase().includes('sedikit'))).toBe(true);
  });

  it('routes unreviewed findings to staff review before action', () => {
    const [item] = buildActionCenterItems([{
      findingCode: 'FND-PENDING',
      issueTitle: 'Slow service',
      issueSummary: 'Students report a long wait.',
      aspectCode: 'administrative_service',
      reasonCategory: 'service_speed',
      findingType: 'service_weakness',
      reviewStatus: 'pending_review',
      uniqueFeedbackCount: 8,
      mentionCount: 8,
      sentimentDistribution: { negative: 8 },
      minorityViews: [],
      singleFeedbackSupport: false,
    }]);
    expect(item.decision).toBe('staff_review');
    expect(item.suggestedActions[0]).toContain('Tinjau bukti');
  });

  it('summarizes whole-archive counts and preserves minority counts', () => {
    const summary = buildActionCenterNarrative({
      totalBatches: 2,
      totalFeedback: 120,
      totalFindings: 14,
      actionCandidates: 3,
      minorityFindings: 2,
      themes: [{ aspectCode: 'campus_facilities', count: 31 }],
    });
    expect(summary).toContain('120 feedback');
    expect(summary).toContain('2 temuan');
    expect(summary).toContain('campus facilities');
  });
});
