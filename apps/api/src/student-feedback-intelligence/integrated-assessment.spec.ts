import { describe, expect, it } from 'vitest';
import { buildIntegratedAssessment } from './integrated-assessment.js';

const initial = {
  batch: { id: 1, batchCode: 'BATCH-INITIAL', title: 'Form 1' },
  totalApprovedFindings: 2,
  followUpCriteriaCount: 2,
  items: [
    { findingId: 'FND-1', status: 'follow_up_recommended', targetCriteria: { findingIds: ['FND-1'], aspectCodes: ['service_speed'], targetGroups: ['affected_students'], rationale: 'Evidence supports follow-up.', eligibilityDescription: 'Staff review required.' } },
    { findingId: 'FND-2', status: 'follow_up_recommended', targetCriteria: { findingIds: ['FND-2'], aspectCodes: ['digital_service_usability'], targetGroups: ['affected_students'], rationale: 'Evidence supports follow-up.', eligibilityDescription: 'Staff review required.' } },
  ],
};
const followUp = {
  batch: { id: 2, batchCode: 'BATCH-FOLLOWUP', title: 'Form 2' },
  totalFollowUpResponses: 4,
  linkedAssessmentCount: 2,
  linkedAssessments: [
    { initialFinding: { findingCode: 'FND-1', aspectCode: 'service_speed' }, followUpResponseCount: 2, additionalAspects: [{ aspectCode: 'staff_responsiveness', uniqueFeedbackCount: 1 }] },
    { initialFinding: { findingCode: 'FND-OTHER', aspectCode: 'service_availability' }, followUpResponseCount: 1, additionalAspects: [] },
  ],
  unlinkedFollowUp: { count: 1, feedbackIds: ['FU-4'] },
  unresolvedLinks: { count: 0, references: [], feedbackIds: [] },
};

describe('Integrated two-stage assessment', () => {
  it('summarizes cross-batch follow-up traceability and outstanding criteria', () => {
    const result = buildIntegratedAssessment(initial, followUp);
    expect(result).toMatchObject({
      initialBatch: { id: 1 },
      followUpBatch: { id: 2 },
      approvedInitialFindingCount: 2,
      proposedFollowUpCriteriaCount: 2,
      findingsWithCriteriaButNoLinkedResponses: ['FND-2'],
      totalFollowUpResponses: 4,
      responsesLinkedToSelectedInitialBatch: 2,
      responsesLinkedToOtherInitialFindings: 1,
      unlinkedFollowUpResponses: 1,
      followUpLinkCoveragePercent: 50,
      newlyObservedAspectCodes: ['staff_responsiveness'],
    });
    expect(result.notes.join(' ')).toContain('not an AI accuracy score');
  });

  it('returns null link coverage when the follow-up batch is empty', () => {
    const result = buildIntegratedAssessment(initial, {
      ...followUp,
      totalFollowUpResponses: 0,
      linkedAssessments: [],
      unlinkedFollowUp: { count: 0, feedbackIds: [] },
    });
    expect(result.followUpLinkCoveragePercent).toBeNull();
    expect(result.findingsWithCriteriaButNoLinkedResponses).toEqual(['FND-1', 'FND-2']);
  });
});
