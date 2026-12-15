export type ErrorCategory =
  | 'aspect_false_positive'
  | 'aspect_false_negative'
  | 'sentiment_error'
  | 'reason_error'
  | 'evidence_error'
  | 'consolidation_merge'
  | 'consolidation_split'
  | 'singleton_drop'
  | 'minority_drop';

export interface ErrorCase {
  feedbackId: string;
  category: ErrorCategory;
  expected: string;
  predicted: string;
  note?: string;
}

export function summarizeErrors(cases: ErrorCase[]) {
  const counts = new Map<ErrorCategory, number>();
  const byFeedback = new Map<string, ErrorCase[]>();
  cases.forEach((item) => {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    const values = byFeedback.get(item.feedbackId) ?? [];
    values.push(item);
    byFeedback.set(item.feedbackId, values);
  });

  return {
    total: cases.length,
    byCategory: Object.fromEntries([...counts.entries()].sort(([a], [b]) => a.localeCompare(b))),
    affectedFeedback: byFeedback.size,
    casesByFeedback: Object.fromEntries([...byFeedback.entries()].sort(([a], [b]) => a.localeCompare(b))),
    cases,
  };
}
