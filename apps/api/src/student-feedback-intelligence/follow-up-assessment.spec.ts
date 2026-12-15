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

  it('shows zero-response groups, small samples, unique respondent coverage and diagnostic values', () => {
    const diagnosticFindings = {
      condition: { status: 'stated', value: 'The portal fails to load', evidenceQuote: 'Portal tidak bisa dibuka' },
      frequency: { status: 'stated', value: 'Several times a week', evidenceQuote: 'Beberapa kali seminggu' },
      impact: { status: 'not_stated' },
      reason: { status: 'not_stated' },
      resolution_status: { status: 'not_stated' },
    };
    const records = [
      response({
        feedbackId: 'FU-COVERAGE-1',
        respondentId: 'RESP-1',
        respondentGroups: ['affected_students', 'potentially_affected_students'],
        groupEligibleCounts: { affected_students: 4, potentially_affected_students: 2 },
        analysis: {
          diagnosticFindings,
          findingRelationship: { type: 'confirmed', explanation: 'Same access failure.', evidenceQuote: 'Portal tidak bisa dibuka', reviewRequired: true },
          aspectMentions: [{
            aspectCode: 'service_speed', sentiment: 'negative', reasonCategory: 'long_waiting_time',
            evidence: [{ id: 50, status: 'valid' }],
          }],
        },
      }),
      response({
        feedbackId: 'FU-COVERAGE-2',
        respondentId: 'RESP-1',
        respondentGroups: ['affected_students', 'potentially_affected_students'],
        groupEligibleCounts: { affected_students: 4, potentially_affected_students: 2 },
        analysis: {
          diagnosticFindings,
          findingRelationship: { type: 'resolved', explanation: 'Issue explicitly fixed.', evidenceQuote: 'Portal sudah normal kembali', reviewRequired: false, reviewStatus: 'accepted' },
          aspectMentions: [{
            aspectCode: 'service_speed', sentiment: 'positive', reasonCategory: 'fast_service',
            evidence: [{ id: 51, status: 'valid' }],
          }],
        },
      }),
    ];
    const result = buildFollowUpAssessment(records, [initialFinding]);
    const summary = result.linkedAssessments[0];
    expect(summary.respondentGroupCounts.affected_students).toMatchObject({
      total: 2, uniqueRespondents: 1, eligibleCount: 4, responseCoveragePercent: 25,
      sampleSizeWarning: true, noResponses: false,
      diagnosticDimensions: {
        condition: { stated: 2, notStated: 0, values: { 'The portal fails to load': 2 } },
        impact: { stated: 0, notStated: 2 },
      },
    });
    expect(summary.respondentGroupCounts.unaffected_users).toMatchObject({
      total: 0, uniqueRespondents: 0, noResponses: true, responseCoveragePercent: null,
    });
    expect(summary.relationshipDistribution).toMatchObject({ confirmed: 1, resolved: 1 });
    expect(summary.relationshipReviewRequiredCount).toBe(1);
    expect(summary.relationshipReviewedCount).toBe(1);
    expect(summary.diagnosticSummary.frequency).toMatchObject({
      statedCount: 2, notStatedCount: 0, values: { 'Several times a week': 2 },
    });
  });

  it('does not estimate unique respondents or coverage when respondent IDs are absent', () => {
    const result = buildFollowUpAssessment([
      response({
        feedbackId: 'FU-NO-ID',
        respondentGroups: ['affected_students'],
        respondentId: null,
        groupEligibleCounts: { affected_students: 100 },
      }),
    ], [initialFinding]);
    expect(result.linkedAssessments[0].respondentGroupCounts.affected_students).toMatchObject({
      total: 1,
      uniqueRespondents: null,
      responsesWithoutRespondentId: 1,
      sampleSizeUnavailable: true,
      sampleSizeWarning: false,
      eligibleCount: 100,
      responseCoveragePercent: null,
    });
  });

  it('withholds response coverage when any group response lacks its eligible denominator', () => {
    const result = buildFollowUpAssessment([
      response({
        feedbackId: 'FU-HAS-DENOMINATOR',
        respondentId: 'RESP-1',
        groupEligibleCounts: { affected_students: 100 },
      }),
      response({
        feedbackId: 'FU-MISSING-DENOMINATOR',
        respondentId: 'RESP-2',
        groupEligibleCounts: null,
      }),
    ], [initialFinding]);
    expect(result.linkedAssessments[0].respondentGroupCounts.affected_students).toMatchObject({
      total: 2,
      uniqueRespondents: 2,
      eligibleCount: null,
      responsesWithoutEligibleCount: 1,
      responseCoverageUnavailable: true,
      responseCoveragePercent: null,
      eligibilityCountConflict: false,
    });
  });

  it('does not report response coverage above 100 percent', () => {
    const result = buildFollowUpAssessment([
      response({ feedbackId: 'FU-1', respondentId: 'RESP-1', groupEligibleCounts: { affected_students: 1 } }),
      response({ feedbackId: 'FU-2', respondentId: 'RESP-2', groupEligibleCounts: { affected_students: 1 } }),
    ], [initialFinding]);
    expect(result.linkedAssessments[0].respondentGroupCounts.affected_students).toMatchObject({
      uniqueRespondents: 2,
      eligibleCount: 1,
      eligibilityCountConflict: true,
      responseCoveragePercent: null,
    });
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
