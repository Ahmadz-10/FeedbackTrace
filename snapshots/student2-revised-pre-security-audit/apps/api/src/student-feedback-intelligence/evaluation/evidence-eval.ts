import { evidenceMetrics, type EvidenceMetricInput } from './metrics.js';

export interface EvidenceEvaluationRow {
  feedback_id: string;
  text: string;
  evidence_quotes?: string[];
  evidence?: Array<{ quote: string; start_char?: number | null; end_char?: number | null }>;
  expected_reference_feedback_ids?: string[];
  reference_feedback_ids?: string[];
}

function quoteMatch(expected: string[][], predicted: string[][]) {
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

/**
 * Measures exact quote agreement, source substring/offset validity, and linked
 * feedback reference integrity separately. A quote can exist in the source but
 * still fail semantic annotation review; that requires human adjudication.
 */
export function evaluateEvidenceAndReferences(
  goldRows: readonly EvidenceEvaluationRow[],
  predictedRows: readonly EvidenceEvaluationRow[],
) {
  const predictions = new Map(predictedRows.map((row) => [row.feedback_id, row]));
  const expectedEvidence = goldRows.map((row) => row.evidence_quotes ?? []);
  const predictedEvidence = goldRows.map((row) =>
    predictions.get(row.feedback_id)?.evidence?.map((item) => item.quote)
      ?? predictions.get(row.feedback_id)?.evidence_quotes ?? [],
  );
  const hasGoldEvidence = goldRows.some((row) => row.evidence_quotes !== undefined);
  const exactMatch = hasGoldEvidence ? quoteMatch(expectedEvidence, predictedEvidence) : null;

  const validityItems: EvidenceMetricInput[] = goldRows.flatMap((row) => {
    const prediction = predictions.get(row.feedback_id);
    if (!prediction) return [];
    if (prediction.evidence) {
      return prediction.evidence.map((item) => ({
        quote: item.quote,
        source: row.text,
        startChar: item.start_char,
        endChar: item.end_char,
      }));
    }
    return (prediction.evidence_quotes ?? []).map((quote) => ({ quote, source: row.text }));
  });
  const validity = evidenceMetrics(validityItems);

  const hasGoldReferences = goldRows.some((row) => row.expected_reference_feedback_ids !== undefined);
  let references: null | {
    expectedLinks: number;
    predictedLinks: number;
    validReferences: number;
    invalidReferences: number;
    integrityRate: number;
    precision: number;
    recall: number;
    f1: number;
    exactMatchRate: number;
  } = null;

  if (hasGoldReferences) {
    const knownFeedbackIds = new Set(goldRows.map((row) => row.feedback_id));
    const expectedPairs = new Set<string>();
    const predictedPairs = new Set<string>();
    let totalPredicted = 0;
    let validReferences = 0;
    let invalidReferences = 0;
    let exactRows = 0;

    for (const gold of goldRows) {
      const expected = new Set(gold.expected_reference_feedback_ids ?? []);
      const predicted = predictions.get(gold.feedback_id)?.reference_feedback_ids ?? [];
      for (const id of expected) expectedPairs.add(JSON.stringify([gold.feedback_id, id]));
      const seen = new Set<string>();
      let rowValid = true;
      for (const id of predicted) {
        totalPredicted += 1;
        if (!knownFeedbackIds.has(id) || seen.has(id)) {
          invalidReferences += 1;
          rowValid = false;
          continue;
        }
        seen.add(id);
        validReferences += 1;
        predictedPairs.add(JSON.stringify([gold.feedback_id, id]));
      }
      if (rowValid && expected.size === seen.size && [...expected].every((id) => seen.has(id))) exactRows += 1;
    }

    const overlap = [...predictedPairs].filter((pair) => expectedPairs.has(pair)).length;
    const precision = predictedPairs.size ? overlap / predictedPairs.size : 0;
    const recall = expectedPairs.size ? overlap / expectedPairs.size : 0;
    references = {
      expectedLinks: expectedPairs.size,
      predictedLinks: totalPredicted,
      validReferences,
      invalidReferences,
      integrityRate: totalPredicted ? validReferences / totalPredicted : 0,
      precision,
      recall,
      f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0,
      exactMatchRate: exactRows / (goldRows.length || 1),
    };
  }

  return { validity, exactMatch, references };
}
