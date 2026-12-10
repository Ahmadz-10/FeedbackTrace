export interface IntegratedProblemIdentification {
  batch: { id: number; batchCode: string; title: string | null };
  totalApprovedFindings: number;
  followUpCriteriaCount: number;
  items: Array<{
    findingId: string;
    status: string;
    targetCriteria: { findingIds: string[]; aspectCodes: string[]; targetGroups: string[]; rationale: string; eligibilityDescription: string } | null;
  }>;
}

export interface IntegratedFollowUpAssessment {
  batch: { id: number; batchCode: string; title: string | null };
  totalFollowUpResponses: number;
  linkedAssessmentCount: number;
  linkedAssessments: Array<{
    initialFinding: { findingCode: string; aspectCode: string };
    followUpResponseCount: number;
    additionalAspects: Array<{ aspectCode: string; uniqueFeedbackCount: number }>;
  }>;
  unlinkedFollowUp: { count: number; feedbackIds: string[] };
  unresolvedLinks: { count: number; references: string[]; feedbackIds: string[] };
}

/**
 * Combines the two separately imported batches into a traceable workflow summary.
 * Counts are descriptive workflow coverage, not causal or research-accuracy metrics.
 */
export function buildIntegratedAssessment(
  initial: IntegratedProblemIdentification,
  followUp: IntegratedFollowUpAssessment,
) {
  const initialFindingIds = new Set(initial.items.map((item) => item.findingId));
  const linkedToSelectedInitial = followUp.linkedAssessments.filter((item) =>
    initialFindingIds.has(item.initialFinding.findingCode),
  );
  const linkedOutsideSelectedInitial = followUp.linkedAssessments.filter((item) =>
    !initialFindingIds.has(item.initialFinding.findingCode),
  );
  const linkedToSelectedCount = linkedToSelectedInitial.reduce((sum, item) => sum + item.followUpResponseCount, 0);
  const linkedOutsideCount = linkedOutsideSelectedInitial.reduce((sum, item) => sum + item.followUpResponseCount, 0);
  const totalFollowUpResponses = followUp.totalFollowUpResponses;
  const newAspects = [...new Set(linkedToSelectedInitial.flatMap((item) =>
    item.additionalAspects.map((aspect) => aspect.aspectCode),
  ))].sort();
  const findingsWithCriteria = initial.items.filter((item) => item.targetCriteria !== null);
  const criteriaWithoutFollowUp = findingsWithCriteria
    .filter((item) => !linkedToSelectedInitial.some((linked) => linked.initialFinding.findingCode === item.findingId))
    .map((item) => item.findingId)
    .sort();

  return {
    initialBatch: initial.batch,
    followUpBatch: followUp.batch,
    approvedInitialFindingCount: initial.totalApprovedFindings,
    proposedFollowUpCriteriaCount: initial.followUpCriteriaCount,
    findingsWithCriteriaButNoLinkedResponses: criteriaWithoutFollowUp,
    totalFollowUpResponses,
    responsesLinkedToSelectedInitialBatch: linkedToSelectedCount,
    responsesLinkedToOtherInitialFindings: linkedOutsideCount,
    unlinkedFollowUpResponses: followUp.unlinkedFollowUp.count,
    unresolvedFindingReferences: followUp.unresolvedLinks.count,
    followUpLinkCoveragePercent: totalFollowUpResponses
      ? Math.round(linkedToSelectedCount / totalFollowUpResponses * 1000) / 10
      : null,
    comparedInitialFindings: linkedToSelectedInitial,
    newlyObservedAspectCodes: newAspects,
    notes: [
      'Link coverage describes the share of follow-up responses linked to approved findings from the selected initial batch; it is not an AI accuracy score.',
      'A more positive follow-up sentiment is not proof that a service issue was resolved.',
      'Student 1 remains responsible for deterministic eligibility, consent, form approval and response distribution.',
      'Findings without target-group metadata or follow-up responses remain visible for staff review.',
    ],
  };
}
