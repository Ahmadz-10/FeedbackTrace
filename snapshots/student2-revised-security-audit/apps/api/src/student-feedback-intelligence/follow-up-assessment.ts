const GROUPS = [
  'affected_students',
  'unaffected_users',
  'potentially_affected_students',
  'previously_resolved_cases',
] as const;
const SENTIMENTS = ['positive', 'negative', 'neutral', 'mixed'] as const;
const RELATIONSHIPS = ['confirmed', 'expanded', 'contradicted', 'resolved', 'not_confirmed', 'new'] as const;
const DIAGNOSTIC_DIMENSIONS = ['condition', 'frequency', 'impact', 'reason', 'resolution_status'] as const;
const SMALL_SAMPLE_THRESHOLD = 5;
type Sentiment = typeof SENTIMENTS[number];
type Group = typeof GROUPS[number];
type DiagnosticDimension = typeof DIAGNOSTIC_DIMENSIONS[number];

type DiagnosticValue = { status?: string; value?: string; evidenceQuote?: string; reviewRequired?: boolean };
type DiagnosticSummary = Record<DiagnosticDimension, {
  statedCount: number;
  notStatedCount: number;
  values: Record<string, number>;
}>;

function emptyDiagnosticSummary(): DiagnosticSummary {
  return {
    condition: { statedCount: 0, notStatedCount: 0, values: {} },
    frequency: { statedCount: 0, notStatedCount: 0, values: {} },
    impact: { statedCount: 0, notStatedCount: 0, values: {} },
    reason: { statedCount: 0, notStatedCount: 0, values: {} },
    resolution_status: { statedCount: 0, notStatedCount: 0, values: {} },
  };
}

function emptyGroupCount() {
  return {
    total: 0,
    uniqueRespondents: null as number | null,
    responsesWithoutRespondentId: 0,
    sampleSizeUnavailable: false,
    sentimentDistribution: { positive: 0, negative: 0, neutral: 0, mixed: 0 } as Record<Sentiment, number>,
    unclassified: 0,
    noResponses: true,
    sampleSizeWarning: false,
    eligibleCount: null as number | null,
    eligibilityCountConflict: false,
    responsesWithoutEligibleCount: 0,
    responseCoverageUnavailable: false,
    responseCoveragePercent: null as number | null,
    diagnosticDimensions: {
      condition: { stated: 0, notStated: 0, values: {} as Record<string, number> },
      frequency: { stated: 0, notStated: 0, values: {} as Record<string, number> },
      impact: { stated: 0, notStated: 0, values: {} as Record<string, number> },
      reason: { stated: 0, notStated: 0, values: {} as Record<string, number> },
      resolution_status: { stated: 0, notStated: 0, values: {} as Record<string, number> },
    },
  };
}

export interface FollowUpAssessmentRecord {
  feedbackId: string;
  responseStage: string | null;
  formId: string | null;
  respondentGroup: string | null;
  respondentGroups?: unknown;
  respondentId?: string | null;
  groupEligibleCounts?: unknown;
  questionText?: string | null;
  diagnosticDimension?: string | null;
  relatedFindingCode: string | null;
  analysis?: {
    diagnosticFindings?: Partial<Record<DiagnosticDimension, DiagnosticValue>> | null;
    findingRelationship?: {
      type?: string;
      explanation?: string;
      evidenceQuote?: string | null;
      reviewRequired?: boolean;
      reviewStatus?: string;
    } | null;
    aspectMentions: Array<{
      aspectCode: string;
      sentiment: string;
      reasonCategory: string;
      evidence: Array<{ id: number; status: string }>;
    }>;
  } | null;
}

export interface FollowUpAssessmentFinding {
  findingCode: string;
  reviewStatus: string;
  issueTitle: string;
  issueSummary: string;
  aspectCode: string;
  findingType: string;
  sentimentDistribution: Record<string, number>;
  uniqueFeedbackCount: number;
}

/** Compare follow-up responses to approved initial findings without claiming causation or resolution. */
export function buildFollowUpAssessment(
  records: FollowUpAssessmentRecord[],
  initialFindings: FollowUpAssessmentFinding[],
) {
  const followUps = records.filter((record) =>
    record.responseStage === 'follow_up' || ['FORM-2A', 'FORM-2B', 'FORM-2C'].includes(record.formId ?? ''),
  );
  const approvedByCode = new Map(initialFindings
    .filter((finding) => finding.reviewStatus === 'approved')
    .map((finding) => [finding.findingCode, finding]));
  const linkedCodes = new Set(followUps
    .map((record) => record.relatedFindingCode)
    .filter((code): code is string => Boolean(code) && approvedByCode.has(code as string)));

  const linkedAssessments = [...linkedCodes].sort().map((findingCode) => {
    const finding = approvedByCode.get(findingCode)!;
    const linkedRecords = followUps.filter((record) => record.relatedFindingCode === findingCode);
    const sentimentDistribution: Record<Sentiment, number> = { positive: 0, negative: 0, neutral: 0, mixed: 0 };
    const groupCounts = Object.fromEntries(GROUPS.map((group) => [group, emptyGroupCount()])) as Record<Group, ReturnType<typeof emptyGroupCount>>;
    const groupRespondents = Object.fromEntries(GROUPS.map((group) => [group, new Set<string>()])) as Record<Group, Set<string>>;
    const groupMissingRespondentIds = Object.fromEntries(GROUPS.map((group) => [group, 0])) as Record<Group, number>;
    const groupEligibility = Object.fromEntries(GROUPS.map((group) => [group, new Set<number>()])) as Record<Group, Set<number>>;
    const groupMissingEligibilityCounts = Object.fromEntries(GROUPS.map((group) => [group, 0])) as Record<Group, number>;
    const formCounts: Record<string, number> = {};
    const evidenceIds = new Set<number>();
    const additionalAspectRecords = new Map<string, Map<string, Set<Sentiment>>>();
    const diagnosticSummary = emptyDiagnosticSummary();
    const relationshipDistribution: Record<typeof RELATIONSHIPS[number], number> = {
      confirmed: 0, expanded: 0, contradicted: 0, resolved: 0, not_confirmed: 0, new: 0,
    };
    let relationshipReviewRequiredCount = 0;
    let relationshipReviewedCount = 0;
    let unclassified = 0;

    for (const record of linkedRecords) {
      formCounts[record.formId ?? 'form_not_supplied'] = (formCounts[record.formId ?? 'form_not_supplied'] ?? 0) + 1;
      const mentions = record.analysis?.aspectMentions ?? [];
      const relevant = mentions.filter((mention) => mention.aspectCode === finding.aspectCode);
      const observed = new Set(relevant
        .map((mention) => mention.sentiment)
        .filter((sentiment): sentiment is Sentiment => SENTIMENTS.includes(sentiment as Sentiment)));
      const sentiment: Sentiment | null = observed.size === 1
        ? [...observed][0]
        : observed.size > 1 ? 'mixed' : null;
      if (sentiment) sentimentDistribution[sentiment] += 1;
      else unclassified += 1;

      const rawGroups = Array.isArray(record.respondentGroups)
        ? record.respondentGroups
        : record.respondentGroup ? [record.respondentGroup] : [];
      const groups = [...new Set(rawGroups.filter((group): group is Group =>
        typeof group === 'string' && GROUPS.includes(group as Group),
      ))];
      const respondentKey = record.respondentId?.trim() || null;
      const eligibleCounts = record.groupEligibleCounts && typeof record.groupEligibleCounts === 'object'
        ? record.groupEligibleCounts as Record<string, unknown>
        : {};
      for (const group of groups) {
        const count = groupCounts[group];
        count.total += 1;
        if (respondentKey) groupRespondents[group].add(respondentKey);
        else groupMissingRespondentIds[group] += 1;
        if (sentiment) count.sentimentDistribution[sentiment] += 1;
        else count.unclassified += 1;
        const eligible = eligibleCounts[group];
        if (Number.isSafeInteger(eligible) && Number(eligible) >= 0) {
          groupEligibility[group].add(Number(eligible));
        } else {
          groupMissingEligibilityCounts[group] += 1;
        }
        for (const dimension of DIAGNOSTIC_DIMENSIONS) {
          const value = record.analysis?.diagnosticFindings?.[dimension];
          if (value?.status === 'stated') {
            count.diagnosticDimensions[dimension].stated += 1;
            if (value.value) {
              count.diagnosticDimensions[dimension].values[value.value] =
                (count.diagnosticDimensions[dimension].values[value.value] ?? 0) + 1;
            }
          } else if (value?.status === 'not_stated') {
            count.diagnosticDimensions[dimension].notStated += 1;
          }
        }
      }

      for (const dimension of DIAGNOSTIC_DIMENSIONS) {
        const value = record.analysis?.diagnosticFindings?.[dimension];
        if (!value || value.status === 'not_stated') {
          if (value) diagnosticSummary[dimension].notStatedCount += 1;
        } else if (value.status === 'stated') {
          diagnosticSummary[dimension].statedCount += 1;
          if (value.value) diagnosticSummary[dimension].values[value.value] = (diagnosticSummary[dimension].values[value.value] ?? 0) + 1;
        }
      }

      const relationship = record.analysis?.findingRelationship;
      if (relationship?.type && RELATIONSHIPS.includes(relationship.type as typeof RELATIONSHIPS[number])) {
        relationshipDistribution[relationship.type as typeof RELATIONSHIPS[number]] += 1;
        if (relationship.reviewRequired) relationshipReviewRequiredCount += 1;
        if (relationship.reviewStatus === 'accepted' || relationship.reviewStatus === 'reclassified' || relationship.reviewStatus === 'rejected') {
          relationshipReviewedCount += 1;
          if (relationship.reviewRequired) relationshipReviewRequiredCount = Math.max(0, relationshipReviewRequiredCount - 1);
        }
      }

      for (const mention of relevant) {
        for (const evidence of mention.evidence) if (evidence.status === 'valid') evidenceIds.add(evidence.id);
      }
      for (const mention of mentions.filter((item) => item.aspectCode !== finding.aspectCode)) {
        const perAspect = additionalAspectRecords.get(mention.aspectCode) ?? new Map<string, Set<Sentiment>>();
        const perFeedback = perAspect.get(record.feedbackId) ?? new Set<Sentiment>();
        if (SENTIMENTS.includes(mention.sentiment as Sentiment)) perFeedback.add(mention.sentiment as Sentiment);
        perAspect.set(record.feedbackId, perFeedback);
        additionalAspectRecords.set(mention.aspectCode, perAspect);
      }
    }

    for (const group of GROUPS) {
      const count = groupCounts[group];
      count.responsesWithoutRespondentId = groupMissingRespondentIds[group];
      count.uniqueRespondents = count.responsesWithoutRespondentId === 0 ? groupRespondents[group].size : null;
      count.noResponses = count.total === 0;
      count.sampleSizeUnavailable = count.total > 0 && count.uniqueRespondents === null;
      count.sampleSizeWarning = count.uniqueRespondents !== null && count.uniqueRespondents > 0
        && count.uniqueRespondents < SMALL_SAMPLE_THRESHOLD;
      const denominators = groupEligibility[group];
      count.responsesWithoutEligibleCount = groupMissingEligibilityCounts[group];
      count.responseCoverageUnavailable = count.total > 0 && count.responsesWithoutEligibleCount > 0;
      if (denominators.size > 1) {
        count.eligibilityCountConflict = true;
      } else if (denominators.size === 1 && !count.responseCoverageUnavailable) {
        count.eligibleCount = [...denominators][0];
        if (count.eligibleCount === 0 || (count.uniqueRespondents !== null && count.uniqueRespondents > count.eligibleCount)) {
          count.eligibilityCountConflict = true;
        } else {
          count.responseCoveragePercent = count.uniqueRespondents !== null
            ? Math.round(count.uniqueRespondents / count.eligibleCount * 1000) / 10
            : null;
        }
      }
    }

    const positive = sentimentDistribution.positive;
    const negative = sentimentDistribution.negative;
    const observedFollowUpSignal = positive > negative
      ? 'more_positive_follow_up_signal'
      : negative > positive ? 'issue_persists_signal' : 'mixed_or_inconclusive';
    const additionalAspects = [...additionalAspectRecords.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([aspectCode, byFeedback]) => {
      const distribution: Record<Sentiment, number> = { positive: 0, negative: 0, neutral: 0, mixed: 0 };
      for (const sentiments of byFeedback.values()) {
        const label: Sentiment = sentiments.size === 1 ? [...sentiments][0] : sentiments.size > 1 ? 'mixed' : 'neutral';
        distribution[label] += 1;
      }
      return { aspectCode, uniqueFeedbackCount: byFeedback.size, sentimentDistribution: distribution };
    });

    return {
      initialFinding: {
        findingCode: finding.findingCode,
        issueTitle: finding.issueTitle,
        issueSummary: finding.issueSummary,
        aspectCode: finding.aspectCode,
        findingType: finding.findingType,
        uniqueFeedbackCount: finding.uniqueFeedbackCount,
        sentimentDistribution: finding.sentimentDistribution,
      },
      followUpResponseCount: linkedRecords.length,
      formCounts,
      respondentGroupCounts: groupCounts,
      sentimentDistribution,
      unclassifiedResponseCount: unclassified,
      observedFollowUpSignal,
      diagnosticSummary,
      relationshipDistribution,
      relationshipReviewRequiredCount,
      relationshipReviewedCount,
      sourceFeedbackIds: linkedRecords.map((record) => record.feedbackId).sort(),
      supportingEvidenceIds: [...evidenceIds].sort((a, b) => a - b),
      additionalAspects,
      interpretation: 'Descriptive comparison only. Relationship classifications are provisional until staff review. Resolution requires explicit resolution evidence; positive sentiment alone does not prove that an issue was resolved. Group response coverage is calculated only when an eligible/invited denominator is supplied. Group counts under five unique respondents carry a small-sample warning. Review original comments, question wording, and minority views before drawing conclusions.',
    };
  });

  const linkedFeedbackIds = new Set(linkedAssessments.flatMap((item) => item.sourceFeedbackIds));
  const unlinkedRecords = followUps.filter((record) => !linkedFeedbackIds.has(record.feedbackId));
  const unresolvedLinkRecords = unlinkedRecords.filter((record) => Boolean(record.relatedFindingCode));
  return {
    totalFollowUpResponses: followUps.length,
    linkedAssessmentCount: linkedAssessments.length,
    linkedAssessments,
    unlinkedFollowUp: {
      count: unlinkedRecords.length - unresolvedLinkRecords.length,
      feedbackIds: unlinkedRecords.filter((record) => !record.relatedFindingCode).map((record) => record.feedbackId).sort(),
    },
    unresolvedLinks: {
      count: unresolvedLinkRecords.length,
      references: [...new Set(unresolvedLinkRecords.map((record) => record.relatedFindingCode).filter(Boolean))].sort(),
      feedbackIds: unresolvedLinkRecords.map((record) => record.feedbackId).sort(),
    },
  };
}
