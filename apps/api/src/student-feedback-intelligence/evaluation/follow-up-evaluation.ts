import { classificationMetrics } from './metrics.js';

export const FOLLOW_UP_DIAGNOSTIC_DIMENSIONS = [
  'condition', 'frequency', 'impact', 'reason', 'resolution_status',
] as const;
export const FINDING_RELATIONSHIP_TYPES = [
  'confirmed', 'expanded', 'contradicted', 'resolved', 'not_confirmed', 'new',
] as const;

type DiagnosticDimension = typeof FOLLOW_UP_DIAGNOSTIC_DIMENSIONS[number];
type RelationshipType = typeof FINDING_RELATIONSHIP_TYPES[number];
type DiagnosticAnnotation = {
  status: 'stated' | 'not_stated';
  value?: string | null;
  evidence_quote?: string | null;
};
type RelationshipAnnotation = {
  type: RelationshipType;
  evidence_quote?: string | null;
};
export interface FollowUpEvaluationRow {
  feedback_id: string;
  text: string;
  diagnostic_findings?: Partial<Record<DiagnosticDimension, DiagnosticAnnotation>>;
  finding_relationship?: RelationshipAnnotation | null;
}

function normalizeExactText(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function exactStringMatch(expected: string[], predicted: string[]) {
  const matches = expected.filter((value, index) =>
    normalizeExactText(value) === normalizeExactText(predicted[index] ?? ''),
  ).length;
  return {
    compared: expected.length,
    exact: matches,
    exactMatchRate: expected.length ? matches / expected.length : null,
  };
}

/**
 * Scores only fields explicitly present in the gold annotations. Missing
 * predictions count as errors; missing gold annotations are never treated as
 * negative labels or perfect predictions. Text values use strict normalized
 * exact match, not semantic equivalence.
 */
export function evaluateFollowUpAnnotations(
  goldRows: readonly FollowUpEvaluationRow[],
  predictedRows: readonly FollowUpEvaluationRow[],
) {
  const predictions = new Map(predictedRows.map((row) => [row.feedback_id, row]));
  const diagnosticResults: Partial<Record<DiagnosticDimension, unknown>> = {};

  for (const dimension of FOLLOW_UP_DIAGNOSTIC_DIMENSIONS) {
    const annotated = goldRows.filter((row) => row.diagnostic_findings?.[dimension] !== undefined);
    if (!annotated.length) continue;

    const expectedStatuses = annotated.map((row) => row.diagnostic_findings![dimension]!.status);
    const predictedStatuses = annotated.map((row) =>
      predictions.get(row.feedback_id)?.diagnostic_findings?.[dimension]?.status ?? '__missing_prediction__',
    );
    const status = classificationMetrics(expectedStatuses, predictedStatuses, ['stated', 'not_stated']);

    const stated = annotated.filter((row) => {
      const item = row.diagnostic_findings![dimension]!;
      return item.status === 'stated' && typeof item.value === 'string' && item.value.trim().length > 0;
    });
    const expectedValues = stated.map((row) => row.diagnostic_findings![dimension]!.value!);
    const predictedValues = stated.map((row) =>
      predictions.get(row.feedback_id)?.diagnostic_findings?.[dimension]?.value ?? '',
    );
    const valueExactMatch = exactStringMatch(expectedValues, predictedValues);

    const goldQuotes = stated
      .map((row) => row.diagnostic_findings![dimension]!.evidence_quote)
      .filter((quote): quote is string => typeof quote === 'string' && quote.length > 0);
    const goldQuoteRows = stated.filter((row) => {
      const quote = row.diagnostic_findings![dimension]!.evidence_quote;
      return typeof quote === 'string' && quote.length > 0;
    });
    const predictedQuotes = goldQuoteRows.map((row) =>
      predictions.get(row.feedback_id)?.diagnostic_findings?.[dimension]?.evidence_quote ?? '',
    );
    const quoteExactMatch = goldQuotes.length ? exactStringMatch(goldQuotes, predictedQuotes) : null;

    const predictedStated = annotated.flatMap((row) => {
      const prediction = predictions.get(row.feedback_id)?.diagnostic_findings?.[dimension];
      return prediction?.status === 'stated'
        ? [{ row, quote: prediction.evidence_quote ?? '' }]
        : [];
    });
    const validEvidence = predictedStated.filter(({ row, quote }) => quote.length > 0 && row.text.includes(quote)).length;

    diagnosticResults[dimension] = {
      annotatedRecords: annotated.length,
      status,
      statedValueExactMatch: valueExactMatch,
      evidenceQuoteExactMatch: quoteExactMatch,
      predictedStatedCount: predictedStated.length,
      validEvidenceQuotes: validEvidence,
      evidenceQuoteValidityRate: predictedStated.length ? validEvidence / predictedStated.length : null,
    };
  }

  const relationshipRows = goldRows.filter((row) => row.finding_relationship !== undefined && row.finding_relationship !== null);
  let relationship: unknown = null;
  if (relationshipRows.length) {
    const expected = relationshipRows.map((row) => row.finding_relationship!.type);
    const predicted = relationshipRows.map((row) =>
      predictions.get(row.feedback_id)?.finding_relationship?.type ?? '__missing_prediction__',
    );
    const typeMetrics = classificationMetrics(expected, predicted, [...FINDING_RELATIONSHIP_TYPES]);

    const quoteRows = relationshipRows.filter((row) =>
      typeof row.finding_relationship?.evidence_quote === 'string' && row.finding_relationship.evidence_quote.length > 0,
    );
    const expectedQuotes = quoteRows.map((row) => row.finding_relationship!.evidence_quote!);
    const predictedQuotes = quoteRows.map((row) =>
      predictions.get(row.feedback_id)?.finding_relationship?.evidence_quote ?? '',
    );
    const quoteExactMatch = expectedQuotes.length ? exactStringMatch(expectedQuotes, predictedQuotes) : null;

    const predictedEvidenceRows = relationshipRows.flatMap((row) => {
      const item = predictions.get(row.feedback_id)?.finding_relationship;
      if (!item || item.type === 'not_confirmed') return [];
      return [{ text: row.text, quote: item.evidence_quote ?? '' }];
    });
    const validEvidence = predictedEvidenceRows.filter(({ text, quote }) => quote.length > 0 && text.includes(quote)).length;

    relationship = {
      annotatedRecords: relationshipRows.length,
      type: typeMetrics,
      evidenceQuoteExactMatch: quoteExactMatch,
      predictedEvidenceCount: predictedEvidenceRows.length,
      validEvidenceQuotes: validEvidence,
      evidenceQuoteValidityRate: predictedEvidenceRows.length
        ? validEvidence / predictedEvidenceRows.length
        : null,
    };
  }

  return Object.keys(diagnosticResults).length || relationship !== null
    ? { diagnosticDimensions: diagnosticResults, findingRelationship: relationship }
    : null;
}
