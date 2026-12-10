const GROUPS = [
  'affected_students',
  'unaffected_users',
  'potentially_affected_students',
  'previously_resolved_cases',
] as const;
const SENTIMENTS = ['positive', 'negative', 'neutral', 'mixed'] as const;
type Sentiment = typeof SENTIMENTS[number];

export interface FollowUpAssessmentRecord {
  feedbackId: string;
  responseStage: string | null;
  formId: string | null;
  respondentGroup: string | null;
  relatedFindingCode: string | null;
  analysis?: {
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
    const groupCounts: Record<string, { total: number; sentimentDistribution: Record<Sentiment, number>; unclassified: number }> = {};
    for (const group of GROUPS) groupCounts[group] = {
      total: 0, sentimentDistribution: { positive: 0, negative: 0, neutral: 0, mixed: 0 }, unclassified: 0,
    };
    const formCounts: Record<string, number> = {};
    const evidenceIds = new Set<number>();
    const additionalAspectRecords = new Map<string, Map<string, Set<Sentiment>>>();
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

      const group = record.respondentGroup;
      if (group && GROUPS.includes(group as typeof GROUPS[number])) {
        groupCounts[group].total += 1;
        if (sentiment) groupCounts[group].sentimentDistribution[sentiment] += 1;
        else groupCounts[group].unclassified += 1;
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
      sourceFeedbackIds: linkedRecords.map((record) => record.feedbackId).sort(),
      supportingEvidenceIds: [...evidenceIds].sort((a, b) => a - b),
      additionalAspects,
      interpretation: 'Descriptive comparison only. A more positive signal does not prove that an issue was resolved; a negative signal does not establish its cause. Review original comments, respondent-group coverage and the question wording before drawing conclusions.',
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
