import { ASPECT_TAXONOMY, REASON_CATEGORIES } from '@feedbacktrace/contracts';
import { classificationMetrics, evidenceMetrics } from './metrics.js';
import { multiLabelMetrics } from './multi-label-metrics.js';
import { pairwiseConsolidationMetrics, retentionMetrics } from './consolidation-eval.js';

export interface PipelineEvaluationRow {
  feedback_id: string;
  text: string;
  sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
  aspects: string[];
  reason_categories?: string[];
  evidence_quotes?: string[];
  evidence?: Array<{ quote: string; start_char?: number | null; end_char?: number | null }>;
  finding_group_id?: string | null;
  single_feedback_support?: boolean;
  minority_feedback_ids?: string[];
}

function assertUniqueIds(rows: readonly PipelineEvaluationRow[], label: string): void {
  const ids = rows.map((row) => row.feedback_id);
  if (new Set(ids).size !== ids.length) throw new Error(label + ' feedback_id values must be unique.');
}

function exactQuoteMetrics(expected: string[][], predicted: string[][]) {
  let truePositive = 0;
  let predictedTotal = 0;
  let expectedTotal = 0;
  let exactRows = 0;
  expected.forEach((row, index) => {
    const expectedSet = new Set(row);
    const predictedSet = new Set(predicted[index]);
    truePositive += [...predictedSet].filter((quote) => expectedSet.has(quote)).length;
    predictedTotal += predictedSet.size;
    expectedTotal += expectedSet.size;
    if (JSON.stringify([...expectedSet].sort()) === JSON.stringify([...predictedSet].sort())) exactRows += 1;
  });
  const precision = predictedTotal ? truePositive / predictedTotal : 0;
  const recall = expectedTotal ? truePositive / expectedTotal : 0;
  return {
    precision,
    recall,
    f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0,
    exactMatchRate: exactRows / (expected.length || 1),
    expectedQuotes: expectedTotal,
    predictedQuotes: predictedTotal,
    exactQuotes: truePositive,
  };
}

function groupRows(rows: readonly PipelineEvaluationRow[]): string[][] | null {
  if (rows.some((row) => !row.finding_group_id)) return null;
  const groups = new Map<string, string[]>();
  for (const row of rows) {
    const key = row.finding_group_id!;
    const values = groups.get(key) ?? [];
    values.push(row.feedback_id);
    groups.set(key, values);
  }
  return [...groups.values()];
}

/**
 * Compares one pipeline prediction row per gold feedback row. No evaluation
 * scores are inferred when optional annotations (reason, evidence, grouping)
 * are missing from the supplied gold file.
 */
export function evaluateTaskAPipeline(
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
  const sentiment = classificationMetrics(
    goldRows.map((row) => row.sentiment),
    aligned.map((row) => row.sentiment),
    ['positive', 'negative', 'neutral', 'mixed'],
  );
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

  const expectedEvidence = goldRows.map((row) => row.evidence_quotes ?? []);
  const predictedEvidence = aligned.map((row) => row.evidence?.map((item) => item.quote) ?? row.evidence_quotes ?? []);
  const evidenceExact = goldRows.some((row) => row.evidence_quotes !== undefined)
    ? exactQuoteMetrics(expectedEvidence, predictedEvidence)
    : null;
  const validityItems = goldRows.flatMap((row, index) => {
    const evidence = aligned[index].evidence;
    if (evidence) {
      return evidence.map((item) => ({
        quote: item.quote,
        source: row.text,
        startChar: item.start_char,
        endChar: item.end_char,
      }));
    }
    return (aligned[index].evidence_quotes ?? []).map((quote) => ({ quote, source: row.text }));
  });
  const evidenceValidity = evidenceMetrics(validityItems);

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
    sentiment: {
      accuracy: sentiment.accuracy,
      macroF1: sentiment.macroF1,
      microF1: sentiment.microF1,
      confusionMatrix: sentiment.confusionMatrix,
      perClass: sentiment.perClass,
    },
    aspects,
    reasons,
    evidence: { validity: evidenceValidity, exactMatch: evidenceExact },
    consolidation,
    singleFeedbackRetention,
    minorityRetention,
  };
}
