import { describe, expect, it } from 'vitest';
import { buildProblemIdentification, type ProblemIdentificationFinding } from './problem-identification.js';

function finding(overrides: Partial<ProblemIdentificationFinding> = {}): ProblemIdentificationFinding {
  return {
    findingCode: 'FND-001',
    reviewStatus: 'approved',
    aspectCode: 'service_speed',
    findingType: 'service_weakness',
    issueTitle: 'Long waiting time',
    issueSummary: 'Students report long queues.',
    uniqueFeedbackCount: 2,
    sentimentDistribution: { positive: 0, negative: 2, neutral: 0, mixed: 0 },
    feedbackLinks: [
      { feedbackRecord: {
        feedbackId: 'FB-1', responseStage: 'initial', formId: 'FORM-1',
        respondentGroup: 'affected_students', ratingScore: 2, ratingScaleMin: 1, ratingScaleMax: 5,
        analysis: { aspectMentions: [{ aspectCode: 'service_speed', evidence: [{ id: 12, status: 'valid' }, { id: 13, status: 'invalid' }] }] },
      } },
      { feedbackRecord: {
        feedbackId: 'FB-2', responseStage: 'initial', formId: 'FORM-1',
        respondentGroup: 'unaffected_users', ratingScore: 4, ratingScaleMin: 1, ratingScaleMax: 5,
        analysis: { aspectMentions: [{ aspectCode: 'service_speed', evidence: [{ id: 14, status: 'valid' }] }] },
      } },
      { feedbackRecord: {
        feedbackId: 'FB-FU', responseStage: 'follow_up', formId: 'FORM-2A',
        respondentGroup: 'affected_students', ratingScore: 1, ratingScaleMin: 1, ratingScaleMax: 5,
      } },
    ],
    ...overrides,
  };
}

describe('Problem Identification', () => {
  it('derives follow-up target groups only from linked initial records and valid evidence', () => {
    const [result] = buildProblemIdentification([finding()]);
    expect(result.status).toBe('follow_up_recommended');
    expect(result.targetCriteria).toMatchObject({
      findingIds: ['FND-001'],
      aspectCodes: ['service_speed'],
      targetGroups: ['affected_students', 'unaffected_users'],
    });
    expect(result.sourceFeedbackIds).toEqual(['FB-1', 'FB-2']);
    expect(result.supportingEvidenceIds).toEqual([12, 14]);
    expect(result.respondentGroupCounts).toMatchObject({ affected_students: 1, unaffected_users: 1 });
    expect(result.ratingContext).toMatchObject({
      ratedResponseCount: 2,
      meanNormalizedScalePosition: 50,
    });
    expect(result.ratingContext.interpretation).toContain('not a satisfaction percentage');
  });

  it('retains overlapping respondent cohorts when proposing follow-up criteria', () => {
    const [result] = buildProblemIdentification([finding({
      feedbackLinks: [{
        feedbackRecord: {
          feedbackId: 'FB-OVERLAP',
          responseStage: 'initial',
          formId: 'FORM-1',
          respondentGroup: 'affected_students',
          respondentGroups: ['potentially_affected_students'],
          ratingScore: null,
          ratingScaleMin: null,
          ratingScaleMax: null,
        },
      }],
    })]);
    expect(result.respondentGroupCounts).toMatchObject({
      affected_students: 1,
      potentially_affected_students: 1,
    });
    expect(result.targetCriteria?.targetGroups).toEqual(['affected_students', 'potentially_affected_students']);
  });

  it('does not manufacture target groups when respondent-group metadata is missing', () => {
    const [result] = buildProblemIdentification([finding({
      feedbackLinks: [{ feedbackRecord: {
        feedbackId: 'FB-1', responseStage: 'initial', formId: 'FORM-1',
        respondentGroup: null, ratingScore: null, ratingScaleMin: null, ratingScaleMax: null,
      } }],
    })]);
    expect(result.status).toBe('needs_respondent_group_metadata');
    expect(result.targetCriteria).toBeNull();
  });

  it('does not recommend follow-up for a service strength or expose unapproved findings', () => {
    const results = buildProblemIdentification([
      finding({ findingCode: 'FND-STRENGTH', findingType: 'service_strength' }),
      finding({ findingCode: 'FND-PENDING', reviewStatus: 'pending_review' }),
    ]);
    expect(results).toHaveLength(1);
    expect(results[0].status).toBe('monitor_strength');
    expect(results[0].targetCriteria).toBeNull();
  });

  it('marks a finding with no initial-stage source records as missing group metadata', () => {
    const [result] = buildProblemIdentification([finding({
      feedbackLinks: [{ feedbackRecord: {
        feedbackId: 'FB-FU', responseStage: 'follow_up', formId: 'FORM-2B',
        respondentGroup: 'affected_students', ratingScore: null, ratingScaleMin: null, ratingScaleMax: null,
      } }],
    })]);
    expect(result.status).toBe('needs_respondent_group_metadata');
    expect(result.sourceFeedbackIds).toEqual([]);
  });
});
