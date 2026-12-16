import { followUpTargetCriteriaSchema } from '@feedbacktrace/contracts';

const GROUP_ORDER = [
  'affected_students',
  'unaffected_users',
  'potentially_affected_students',
  'previously_resolved_cases',
] as const;

export interface ProblemIdentificationRecord {
  feedbackId: string;
  responseStage: string | null;
  formId: string | null;
  respondentGroup: string | null;
  respondentGroups?: unknown;
  ratingScore: number | null;
  ratingScaleMin: number | null;
  ratingScaleMax: number | null;
  analysis?: {
    aspectMentions: Array<{
      aspectCode: string;
      evidence: Array<{ id: number; status: string }>;
    }>;
  } | null;
}

export interface ProblemIdentificationFinding {
  findingCode: string;
  reviewStatus: string;
  aspectCode: string;
  findingType: string;
  issueTitle: string;
  issueSummary: string;
  uniqueFeedbackCount: number;
  sentimentDistribution: Record<string, number>;
  minorityViews?: unknown;
  reasonCategory?: string;
  feedbackLinks: Array<{ feedbackRecord: ProblemIdentificationRecord }>;
}

/**
 * Produces explainable follow-up criteria from staff-approved initial findings.
 * The algorithm uses observed group metadata and finding type; it never treats
 * model output or respondent-group tags as permission to contact a person.
 */
export function buildProblemIdentification(findings: ProblemIdentificationFinding[]) {
  return findings
    .filter((finding) => finding.reviewStatus === 'approved')
    .map((finding) => {
      const initialRecords = new Map<string, ProblemIdentificationRecord>();
      for (const link of finding.feedbackLinks) {
        const record = link.feedbackRecord;
        if (record.responseStage !== 'initial' && record.formId !== 'FORM-1') continue;
        initialRecords.set(record.feedbackId, record);
      }
      const records = [...initialRecords.values()];
      const respondentGroupCounts: Record<string, number> = {};
      for (const group of GROUP_ORDER) respondentGroupCounts[group] = 0;
      for (const record of records) {
        const rawGroups = [
          ...(Array.isArray(record.respondentGroups) ? record.respondentGroups : []),
          ...(record.respondentGroup ? [record.respondentGroup] : []),
        ];
        for (const group of new Set(rawGroups)) {
          if (typeof group === 'string' && GROUP_ORDER.includes(group as typeof GROUP_ORDER[number])) {
            respondentGroupCounts[group] += 1;
          }
        }
      }
      const targetGroups = GROUP_ORDER.filter((group) => respondentGroupCounts[group] > 0);
      const supportingEvidenceIds = [...new Set(records.flatMap((record) =>
        (record.analysis?.aspectMentions ?? [])
          .filter((mention) => mention.aspectCode === finding.aspectCode)
          .flatMap((mention) => mention.evidence.filter((evidence) => evidence.status === 'valid').map((evidence) => evidence.id)),
      ))].sort((a, b) => a - b);
      const supportingFeedbackIds = records.map((record) => record.feedbackId).sort();

      const ratedRecords = records.filter((record) => record.ratingScore !== null && record.ratingScore !== undefined);
      const normalizedPositions = ratedRecords.flatMap((record) => {
        const minimum = record.ratingScaleMin ?? 1;
        const maximum = record.ratingScaleMax ?? 5;
        const score = record.ratingScore as number;
        return Number.isFinite(score) && Number.isFinite(minimum) && Number.isFinite(maximum) && maximum > minimum
          ? [((score - minimum) / (maximum - minimum)) * 100]
          : [];
      });
      const ratingContext = {
        ratedResponseCount: normalizedPositions.length,
        meanNormalizedScalePosition: normalizedPositions.length
          ? Math.round(normalizedPositions.reduce((sum, value) => sum + value, 0) / normalizedPositions.length * 10) / 10
          : null,
        interpretation: 'Descriptive scale position only. Use the original questionnaire labels to interpret meaning and direction; this value is not a satisfaction percentage and does not determine follow-up eligibility.',
      };

      const needsFollowUp = finding.findingType === 'service_weakness' || finding.findingType === 'mixed';
      const status = needsFollowUp
        ? targetGroups.length ? 'follow_up_recommended' : 'needs_respondent_group_metadata'
        : finding.findingType === 'service_strength' ? 'monitor_strength' : 'review_observation';

      const targetCriteria = needsFollowUp && targetGroups.length
        ? followUpTargetCriteriaSchema.parse({
            findingIds: [finding.findingCode],
            aspectCodes: [finding.aspectCode],
            targetGroups,
            rationale: `Staff-approved ${finding.findingType.replaceAll('_', ' ')} ${finding.findingCode} is supported by ${records.length} linked initial feedback record(s). Observed respondent-group counts: ${targetGroups.map((group) => `${group}=${respondentGroupCounts[group]}`).join(', ')}. The criterion is based on the approved finding and its source records, not frequency alone.`,
            eligibilityDescription: 'Use the listed groups as investigation cohorts only. Student 1 must apply its own deterministic eligibility, consent, and distribution rules. This output does not identify or authorize contact with individual students.',
          })
        : null;

      return {
        findingId: finding.findingCode,
        reviewStatus: 'approved' as const,
        issueTitle: finding.issueTitle,
        issueSummary: finding.issueSummary,
        aspectCode: finding.aspectCode,
        findingType: finding.findingType,
        uniqueFeedbackCount: finding.uniqueFeedbackCount,
        sentimentDistribution: finding.sentimentDistribution,
        minorityViews: Array.isArray(finding.minorityViews) ? finding.minorityViews : [],
        reasonCategory: finding.reasonCategory ?? null,
        status,
        targetCriteria,
        sourceFeedbackIds: supportingFeedbackIds,
        supportingEvidenceIds,
        respondentGroupCounts,
        ratingContext,
      };
    });
}
