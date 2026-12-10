import { describe, expect, it } from 'vitest';
import { buildFollowUpAssessment, type FollowUpAssessmentFinding, type FollowUpAssessmentRecord } from './follow-up-assessment.js';

const initialFinding: FollowUpAssessmentFinding = {
  findingCode: 'FND-QUEUE',
  reviewStatus: 'approved',
  issueTitle: 'Long waiting time',
  issueSummary: 'Initial survey reports long queues.',
  aspectCode: 'service_speed',
  findingType: 'service_weakness',
  uniqueFeedbackCount: 5,
  sentimentDistribution: { positive: 0, negative: 5, neutral: 0, mixed: 0 },
};

function response(overrides: Partial<FollowUpAssessmentRecord> = {}): FollowUpAssessmentRecord {
  return {
    feedbackId: 'FU-1',
    responseStage: 'follow_up',
    formId: 'FORM-2A',
    respondentGroup: 'affected_students',
    relatedFindingCode: 'FND-QUEUE',
    analysis: {
      aspectMentions: [{
        aspectCode: 'service_speed',
        sentiment: 'negative',
        reasonCategory: 'long_waiting_time',
        evidence: [{ id: 41, status: 'valid' }],
      }],
    },
    ...overrides,
  };
}

describe('Follow-up assessment', () => {
  it('links responses to approved initial findings and compares sentiments by respondent group', () => {
    const result = buildFollowUpAssessment([
      response(),
      response({
        feedbackId: 'FU-2',
        respondentGroup: 'unaffected_users',
        formId: 'FORM-2B',
        analysis: { aspectMentions: [{
          aspectCode: 'service_speed', sentiment: 'positive', reasonCategory: 'fast_service',
          evidence: [{ id: 42, status: 'valid' }],
        }] },
      }),
    ], [initialFinding]);
    expect(result).toMatchObject({
      totalFollowUpResponses: 2,
      linkedAssessmentCount: 1,
      linkedAssessments: [{
        initialFinding: { findingCode: 'FND-QUEUE', findingType: 'service_weakness' },
        followUpResponseCount: 2,
        sentimentDistribution: { negative: 1, positive: 1, neutral: 0, mixed: 0 },
        respondentGroupCounts: {
          affected_students: { total: 1, sentimentDistribution: { negative: 1 } },
          unaffected_users: { total: 1, sentimentDistribution: { positive: 1 } },
        },
        observedFollowUpSignal: 'mixed_or_inconclusive',
        supportingEvidenceIds: [41, 42],
      }],
      unlinkedFollowUp: { count: 0 },
    });
  });

  it('preserves unlinked responses and reports references that no longer resolve', () => {
    const result = buildFollowUpAssessment([
      response({ feedbackId: 'FU-UNLINKED', relatedFindingCode: null }),
      response({ feedbackId: 'FU-STALE', relatedFindingCode: 'FND-MISSING' }),
    ], [initialFinding]);
    expect(result.unlinkedFollowUp).toMatchObject({ count: 1, feedbackIds: ['FU-UNLINKED'] });
    expect(result.unresolvedLinks).toMatchObject({ count: 1, references: ['FND-MISSING'], feedbackIds: ['FU-STALE'] });
  });

  it('retains newly discovered aspects in follow-up answers', () => {
    const result = buildFollowUpAssessment([
      response({ analysis: { aspectMentions: [
        { aspectCode: 'service_speed', sentiment: 'negative', reasonCategory: 'long_waiting_time', evidence: [] },
        { aspectCode: 'staff_responsiveness', sentiment: 'negative', reasonCategory: 'slow_or_no_response', evidence: [] },
      ] } }),
    ], [initialFinding]);
    expect(result.linkedAssessments[0].additionalAspects).toEqual([{
      aspectCode: 'staff_responsiveness',
      uniqueFeedbackCount: 1,
      sentimentDistribution: { positive: 0, negative: 1, neutral: 0, mixed: 0 },
    }]);
  });

  it('does not treat follow-up sentiment as proof of issue resolution', () => {
    const result = buildFollowUpAssessment([
      response({ analysis: { aspectMentions: [{
        aspectCode: 'service_speed', sentiment: 'positive', reasonCategory: 'fast_service', evidence: [],
      }] } }),
    ], [initialFinding]);
    expect(result.linkedAssessments[0].observedFollowUpSignal).toBe('more_positive_follow_up_signal');
    expect(result.linkedAssessments[0].interpretation).toContain('does not prove that an issue was resolved');
  });
});
