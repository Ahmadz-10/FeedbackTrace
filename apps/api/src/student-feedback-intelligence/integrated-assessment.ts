export interface IntegratedProblemIdentification {
  batch: { id: number; batchCode: string; title: string | null };
  totalApprovedFindings: number;
  followUpCriteriaCount: number;
  items: Array<{
    findingId: string;
    issueTitle?: string;
    issueSummary?: string;
    aspectCode?: string;
    findingType?: string;
    status: string;
    targetCriteria: { findingIds: string[]; aspectCodes: string[]; targetGroups: string[]; rationale: string; eligibilityDescription: string } | null;
    sourceFeedbackIds?: string[];
    supportingEvidenceIds?: number[];
    respondentGroupCounts?: Record<string, number>;
    minorityViews?: unknown[];
    ratingContext?: unknown;
  }>;
}

export interface IntegratedFollowUpAssessment {
  batch: { id: number; batchCode: string; title: string | null };
  totalFollowUpResponses: number;
  linkedAssessmentCount: number;
  linkedAssessments: Array<{
    initialFinding: { findingCode: string; aspectCode: string; issueTitle?: string; issueSummary?: string; findingType?: string };
    followUpResponseCount: number;
    additionalAspects: Array<{ aspectCode: string; uniqueFeedbackCount: number }>;
    respondentGroupCounts?: Record<string, unknown>;
    diagnosticSummary?: Record<string, unknown>;
    relationshipDistribution?: Record<string, number>;
    relationshipReviewRequiredCount?: number;
    relationshipReviewedCount?: number;
    sourceFeedbackIds?: string[];
    supportingEvidenceIds?: number[];
    [key: string]: unknown;
  }>;
  unlinkedFollowUp: { count: number; feedbackIds: string[] };
  unresolvedLinks: { count: number; references: string[]; feedbackIds: string[] };
}

/**
 * Joins the initial and follow-up evidence into one reviewable QA view.
 * Counts are descriptive workflow coverage, not causal or research-accuracy metrics.
 */
export function buildIntegratedAssessment(
  initial: IntegratedProblemIdentification,
  followUp: IntegratedFollowUpAssessment,
) {
  const initialByCode = new Map(initial.items.map((item) => [item.findingId, item]));
  const initialFindingIds = new Set(initialByCode.keys());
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

  const comparedInitialFindings = linkedToSelectedInitial.map((followUpItem) => {
    const initialItem = initialByCode.get(followUpItem.initialFinding.findingCode)!;
    return {
      ...followUpItem,
      initialContext: {
        findingId: initialItem.findingId,
        issueTitle: initialItem.issueTitle ?? followUpItem.initialFinding.issueTitle ?? null,
        issueSummary: initialItem.issueSummary ?? null,
        aspectCode: initialItem.aspectCode ?? followUpItem.initialFinding.aspectCode,
        findingType: initialItem.findingType ?? null,
        targetCriteria: initialItem.targetCriteria,
        sourceFeedbackIds: initialItem.sourceFeedbackIds ?? [],
        supportingEvidenceIds: initialItem.supportingEvidenceIds ?? [],
        respondentGroupCounts: initialItem.respondentGroupCounts ?? {},
        minorityViews: initialItem.minorityViews ?? [],
        ratingContext: initialItem.ratingContext ?? null,
      },
      evidenceTraceability: {
        initialFeedbackIds: initialItem.sourceFeedbackIds ?? [],
        initialEvidenceIds: initialItem.supportingEvidenceIds ?? [],
        followUpFeedbackIds: followUpItem.sourceFeedbackIds ?? [],
        followUpEvidenceIds: followUpItem.supportingEvidenceIds ?? [],
      },
    };
  });

  const relationshipDistribution: Record<string, number> = {};
  for (const item of comparedInitialFindings) {
    for (const [relationship, count] of Object.entries(item.relationshipDistribution ?? {})) {
      relationshipDistribution[relationship] = (relationshipDistribution[relationship] ?? 0) + count;
    }
  }
  const relationshipReviewRequiredCount = comparedInitialFindings.reduce(
    (sum, item) => sum + (item.relationshipReviewRequiredCount ?? 0), 0,
  );
  const relationshipReviewedCount = comparedInitialFindings.reduce(
    (sum, item) => sum + (item.relationshipReviewedCount ?? 0), 0,
  );
  const groupsWithResponseCoverage = comparedInitialFindings.flatMap((item) =>
    Object.values(item.respondentGroupCounts ?? {}).filter((group) =>
      group && typeof group === 'object' && 'responseCoveragePercent' in group
      && typeof (group as { responseCoveragePercent?: unknown }).responseCoveragePercent === 'number',
    ),
  ).length;
  const smallSampleGroupCount = comparedInitialFindings.reduce((sum, item) =>
    sum + Object.values(item.respondentGroupCounts ?? {}).filter((group) =>
      group && typeof group === 'object' && 'sampleSizeWarning' in group
      && (group as { sampleSizeWarning?: unknown }).sampleSizeWarning === true,
    ).length, 0,
  );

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
    comparedInitialFindings,
    newlyObservedAspectCodes: newAspects,
    synthesis: {
      relationshipDistribution,
      relationshipReviewRequiredCount,
      relationshipReviewedCount,
      groupsWithResponseCoverage,
      smallSampleGroupCount,
      note: 'Relationship labels remain provisional until staff review. Group response coverage is only calculable when eligible/invited denominators are provided. Small-sample warnings and missing diagnostic details must remain visible during interpretation.',
    },
    notes: [
      'Link coverage describes the share of follow-up responses linked to approved findings from the selected initial batch; it is not an AI accuracy score.',
      'A more positive follow-up sentiment is not proof that a service issue was resolved.',
      'Student 1 remains responsible for deterministic eligibility, consent, form approval and response distribution.',
      'Initial minority views, original evidence references, question-aware diagnostic values, group comparisons, and staff relationship-review status are retained in the per-finding synthesis.',
      'Findings without target-group metadata or follow-up responses remain visible for staff review.',
    ],
  };
}
