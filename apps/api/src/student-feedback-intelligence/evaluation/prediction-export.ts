export type ExportSentiment = 'positive' | 'negative' | 'neutral' | 'mixed';
export type ExportDiagnosticDimension = 'condition' | 'frequency' | 'impact' | 'reason' | 'resolution_status';

export interface ExportEvidence {
  quote: string;
  startChar: number | null;
  endChar: number | null;
  status: string;
}

export interface ExportMention {
  aspectCode: string;
  sentiment: string;
  reasonCategory: string;
  evidence: ExportEvidence[];
}

export interface ExportDiagnosticValue {
  status: 'stated' | 'not_stated';
  value?: string | null;
  evidenceQuote?: string | null;
}

export interface ExportFindingRelationship {
  type: 'confirmed' | 'expanded' | 'contradicted' | 'resolved' | 'not_confirmed' | 'new';
  explanation?: string;
  evidenceQuote?: string | null;
  reviewRequired?: boolean;
}

export interface ExportFindingLink {
  finding: {
    findingCode: string;
    singleFeedbackSupport: boolean;
    minorityViews: unknown;
    feedbackLinks: Array<{ feedbackRecord: { feedbackId: string } }>;
  };
}

export interface ExportFeedbackRecord {
  feedbackId: string;
  commentText: string;
  analysis: {
    status: string;
    aspectMentions: ExportMention[];
    diagnosticFindings?: Partial<Record<ExportDiagnosticDimension, ExportDiagnosticValue>> | null;
    findingRelationship?: ExportFindingRelationship | null;
  } | null;
  findingLinks: ExportFindingLink[];
}

export interface Student2PredictionRow {
  feedback_id: string;
  text: string;
  sentiment: ExportSentiment | null;
  aspects: string[];
  reason_categories: string[];
  evidence_quotes: string[];
  evidence: Array<{
    quote: string;
    start_char: number | null;
    end_char: number | null;
  }>;
  finding_group_ids: string[];
  reference_feedback_ids: string[];
  single_feedback_support: boolean;
  minority_feedback_ids: string[];
  diagnostic_findings?: Partial<Record<ExportDiagnosticDimension, {
    status: 'stated' | 'not_stated';
    value?: string | null;
    evidence_quote?: string | null;
  }>>;
  finding_relationship?: {
    type: ExportFindingRelationship['type'];
    explanation?: string;
    evidence_quote?: string | null;
  };
}

/**
 * The gold schema stores one overall sentiment per response while the live
 * model emits sentiment per aspect mention. Aggregate only when aspect
 * mentions exist; diagnostic-only follow-up responses retain a null sentiment
 * rather than receiving an invented neutral label.
 */
export function aggregateMentionSentiment(mentions: readonly ExportMention[]): ExportSentiment {
  if (!mentions.length) {
    throw new Error('Cannot aggregate sentiment: the record has no aspect mentions.');
  }
  const validSentiments = new Set(['positive', 'negative', 'neutral', 'mixed']);
  const unknown = mentions.map((mention) => mention.sentiment).filter((value) => !validSentiments.has(value));
  if (unknown.length) throw new Error('Unknown aspect sentiment value(s): ' + [...new Set(unknown)].join(', '));
  const sentiments = new Set(mentions.map((mention) => mention.sentiment as ExportSentiment));
  if (sentiments.has('mixed') || (sentiments.has('positive') && sentiments.has('negative'))) return 'mixed';
  if (sentiments.has('negative')) return 'negative';
  if (sentiments.has('positive')) return 'positive';
  return 'neutral';
}

function stringArray(value: unknown, key: string): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const candidate = (item as Record<string, unknown>)[key];
    return typeof candidate === 'string' && candidate.trim() ? [candidate.trim()] : [];
  }))].sort();
}

export function buildStudent2PredictionRows(records: readonly ExportFeedbackRecord[]): Student2PredictionRow[] {
  if (!records.length) throw new Error('The selected batch contains no feedback records.');

  const seen = new Set<string>();
  return records.map((record) => {
    if (!record.feedbackId || seen.has(record.feedbackId)) {
      throw new Error('The batch contains a missing or duplicate feedback ID: ' + (record.feedbackId || '(empty)'));
    }
    seen.add(record.feedbackId);

    if (!record.analysis || record.analysis.status !== 'analyzed') {
      throw new Error('Feedback ' + record.feedbackId + ' does not have a successful analysis. Export requires every record to be analyzed.');
    }
    const mentions = record.analysis.aspectMentions;
    const sentiment = mentions.length ? aggregateMentionSentiment(mentions) : null;
    const aspects = [...new Set(mentions.map((mention) => mention.aspectCode).filter(Boolean))].sort();
    const reasonCategories = [...new Set(mentions.map((mention) => mention.reasonCategory).filter(Boolean))].sort();

    const evidenceMap = new Map<string, Student2PredictionRow['evidence'][number]>();
    for (const mention of mentions) {
      for (const evidence of mention.evidence) {
        if (!evidence.quote?.trim()) continue;
        const key = JSON.stringify([evidence.quote, evidence.startChar, evidence.endChar]);
        evidenceMap.set(key, {
          quote: evidence.quote,
          start_char: evidence.startChar,
          end_char: evidence.endChar,
        });
      }
    }
    const evidence = [...evidenceMap.values()];
    const evidenceQuotes = [...new Set(evidence.map((item) => item.quote))];

    const findingLinks = record.findingLinks ?? [];
    const findingGroupIds = [...new Set(findingLinks.map((link) => link.finding.findingCode).filter(Boolean))].sort();
    const referenceFeedbackIds = [...new Set(findingLinks.flatMap((link) =>
      link.finding.feedbackLinks.map((item) => item.feedbackRecord.feedbackId),
    ))].sort();
    const minorityFeedbackIds = [...new Set(findingLinks.flatMap((link) =>
      stringArray(link.finding.minorityViews, 'feedback_id'),
    ))].sort();

    const diagnosticFindings = record.analysis.diagnosticFindings
      ? Object.fromEntries(Object.entries(record.analysis.diagnosticFindings).flatMap(([dimension, value]) =>
          value ? [[dimension, {
            status: value.status,
            ...(value.value !== undefined ? { value: value.value } : {}),
            ...(value.evidenceQuote !== undefined ? { evidence_quote: value.evidenceQuote } : {}),
          }]] : [],
        )) as Student2PredictionRow['diagnostic_findings']
      : undefined;
    const relationship = record.analysis.findingRelationship;
    const findingRelationship = relationship
      ? {
          type: relationship.type,
          ...(relationship.explanation !== undefined ? { explanation: relationship.explanation } : {}),
          ...(relationship.evidenceQuote !== undefined ? { evidence_quote: relationship.evidenceQuote } : {}),
        }
      : undefined;

    return {
      feedback_id: record.feedbackId,
      text: record.commentText,
      sentiment,
      aspects,
      reason_categories: reasonCategories,
      evidence_quotes: evidenceQuotes,
      evidence,
      finding_group_ids: findingGroupIds,
      reference_feedback_ids: referenceFeedbackIds,
      single_feedback_support: findingLinks.some((link) => link.finding.singleFeedbackSupport),
      minority_feedback_ids: minorityFeedbackIds,
      ...(diagnosticFindings ? { diagnostic_findings: diagnosticFindings } : {}),
      ...(findingRelationship ? { finding_relationship: findingRelationship } : {}),
    };
  });
}

export function assertPredictionRowsMatchGold(
  predictions: readonly Student2PredictionRow[],
  goldRows: ReadonlyArray<{ feedback_id: string; text: string }>,
): void {
  const predictionIds = new Set(predictions.map((row) => row.feedback_id));
  const goldIds = new Set(goldRows.map((row) => row.feedback_id));
  if (predictionIds.size !== predictions.length || goldIds.size !== goldRows.length) {
    throw new Error('Prediction and gold files must each contain unique feedback IDs.');
  }
  const missing = [...goldIds].filter((id) => !predictionIds.has(id));
  const extra = [...predictionIds].filter((id) => !goldIds.has(id));
  if (missing.length || extra.length) {
    throw new Error('Batch IDs must exactly match gold IDs. Missing from batch: ' + missing.join(', ') + '; extra in batch: ' + extra.join(', '));
  }

  const predictionById = new Map(predictions.map((row) => [row.feedback_id, row]));
  const textMismatches = goldRows
    .filter((gold) => predictionById.get(gold.feedback_id)?.text !== gold.text)
    .map((gold) => gold.feedback_id);
  if (textMismatches.length) {
    throw new Error('Original feedback text differs from the gold source for: ' + textMismatches.join(', '));
  }
}
