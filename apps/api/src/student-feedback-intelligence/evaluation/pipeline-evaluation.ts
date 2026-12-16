import { ASPECT_TAXONOMY, REASON_CATEGORIES } from '@feedbacktrace/contracts';
import { classificationMetrics } from './metrics.js';
import { evaluateEvidenceAndReferences } from './evidence-eval.js';
import { multiLabelMetrics } from './multi-label-metrics.js';
import { pairwiseConsolidationMetrics, retentionMetrics } from './consolidation-eval.js';
import { evaluateFollowUpAnnotations } from './follow-up-evaluation.js';

export interface PipelineEvaluationRow {
  feedback_id: string;
  text: string;
  sentiment?: 'positive' | 'negative' | 'neutral' | 'mixed' | null;
  aspects: string[];
  reason_categories?: string[];
  evidence_quotes?: string[];
  evidence?: Array<{ quote: string; start_char?: number | null; end_char?: number | null }>;
  finding_group_id?: string | null;
  finding_group_ids?: string[];
  expected_reference_feedback_ids?: string[];
  reference_feedback_ids?: string[];
  single_feedback_support?: boolean;
  minority_feedback_ids?: string[];
  diagnostic_findings?: Record<string, {
    status: 'stated' | 'not_stated';
    value?: string | null;
    evidence_quote?: string | null;
  }>;
  finding_relationship?: {
    type: 'confirmed' | 'expanded' | 'contradicted' | 'resolved' | 'not_confirmed' | 'new';
    evidence_quote?: string | null;
  } | null;
}

function assertUniqueIds(rows: readonly PipelineEvaluationRow[], label: string): void {
  const ids = rows.map((row) => row.feedback_id);
  if (new Set(ids).size !== ids.length) throw new Error(label + ' feedback_id values must be unique.');
}

function groupRows(rows: readonly PipelineEvaluationRow[]): string[][] | null {
  // Gold currently contains one adjudicated group ID per feedback record.
  // Do not calculate partition metrics against overlapping multi-finding predictions.
  if (rows.some((row) => (row.finding_group_ids?.length ?? 0) > 1)) return null;
  if (rows.some((row) => row.finding_group_ids === undefined && !row.finding_group_id)) return null;
  const groups = new Map<string, string[]>();
  for (const row of rows) {
    const keys = row.finding_group_ids ?? (row.finding_group_id ? [row.finding_group_id] : []);
    for (const key of new Set(keys)) {
      const values = groups.get(key) ?? [];
      values.push(row.feedback_id);
      groups.set(key, values);
    }
  }
  return [...groups.values()];
}

/**
 * Compares one pipeline prediction row per gold feedback row. No evaluation
 * scores are inferred when optional annotations are absent from the gold file.
 */
export function evaluateStudentFeedbackIntelligencePipeline(
  goldRows: PipelineEvaluationRow[],
  predictedRows: PipelineEvaluationRow[],
) {
  if (!goldRows.length) throw new Error('Gold evaluation dataset must contain at least one record.');
  assertUniqueIds(goldRows, 'Gold');
  assertUniqueIds(predictedRows, 'Prediction');

  const predictions = new Map(predictedRows.map((row) => [row.feedback_id, row]));
  const missing = goldRows.filter((row) => !predictions.has(row.feedback_id)).map((row) => row.feedback_id);
  const extra = predictedRows.filter((row) => !goldRows.some((gold) => gold.feedback_id === row.feedback_id)).map((row) => row.feedback_id);
  if (missing.length || extra.length) {
    throw new Error('Prediction IDs must exactly match gold IDs. Missing: ' + missing.join(', ') + '; extra: ' + extra.join(', '));
  }

  const aligned = goldRows.map((row) => predictions.get(row.feedback_id)!);
  const sentimentRows = goldRows
    .map((row, index) => ({ gold: row, prediction: aligned[index] }))
    .filter((pair) => pair.gold.sentiment !== undefined && pair.gold.sentiment !== null);
  const sentiment = sentimentRows.length
    ? classificationMetrics(
        sentimentRows.map((pair) => pair.gold.sentiment!),
        sentimentRows.map((pair) => pair.prediction.sentiment ?? '__missing_prediction__'),
        ['positive', 'negative', 'neutral', 'mixed'],
      )
    : null;
  const aspects = multiLabelMetrics(
    goldRows.map((row) => row.aspects),
    aligned.map((row) => row.aspects),
    ASPECT_TAXONOMY.map((item) => item.code),
  );

  const hasGoldReasons = goldRows.some((row) => row.reason_categories !== undefined);
  const reasons = hasGoldReasons
    ? multiLabelMetrics(
        goldRows.map((row) => row.reason_categories ?? []),
        aligned.map((row) => row.reason_categories ?? []),
        [...REASON_CATEGORIES],
      )
    : null;

  const evidenceEvaluation = evaluateEvidenceAndReferences(goldRows, aligned);
  const followUp = evaluateFollowUpAnnotations(goldRows, aligned);

  const expectedGroups = groupRows(goldRows);
  const predictedGroups = groupRows(aligned);
  const consolidation = expectedGroups && predictedGroups
    ? pairwiseConsolidationMetrics(expectedGroups, predictedGroups)
    : null;

  const expectedSingletons = goldRows.filter((row) => row.single_feedback_support).map((row) => row.feedback_id);
  const predictedSingletons = aligned.filter((row) => row.single_feedback_support).map((row) => row.feedback_id);
  const singleFeedbackRetention = goldRows.some((row) => row.single_feedback_support !== undefined)
    ? retentionMetrics(expectedSingletons, predictedSingletons)
    : null;

  const expectedMinorities = [...new Set(goldRows.flatMap((row) => row.minority_feedback_ids ?? []))];
  const predictedMinorities = [...new Set(aligned.flatMap((row) => row.minority_feedback_ids ?? []))];
  const minorityRetention = goldRows.some((row) => row.minority_feedback_ids !== undefined)
    ? retentionMetrics(expectedMinorities, predictedMinorities)
    : null;

  return {
    records: goldRows.length,
    sentiment: sentiment ? {
      accuracy: sentiment.accuracy,
      macroF1: sentiment.macroF1,
      microF1: sentiment.microF1,
      confusionMatrix: sentiment.confusionMatrix,
      perClass: sentiment.perClass,
    } : null,
    aspects,
    reasons,
    evidence: { validity: evidenceEvaluation.validity, exactMatch: evidenceEvaluation.exactMatch },
    referenceIntegrity: evidenceEvaluation.references,
    followUp,
    consolidation,
    singleFeedbackRetention,
    minorityRetention,
  };
}
