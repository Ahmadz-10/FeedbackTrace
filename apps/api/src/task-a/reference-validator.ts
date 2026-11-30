export interface FeedbackReference {
  recordId: number;
  feedbackId: string;
}

export interface ReferenceValidation {
  recordId: number;
  feedbackId: string;
  valid: boolean;
  reason?: 'record_not_in_batch' | 'feedback_id_mismatch';
}

/** Ensures every finding link resolves to the exact record and feedback ID in its batch. */
export function validateFeedbackReferences(
  batchRecords: readonly FeedbackReference[],
  references: readonly FeedbackReference[],
): ReferenceValidation[] {
  const records = new Map(batchRecords.map((record) => [record.recordId, record.feedbackId]));
  return references.map((reference) => {
    if (!records.has(reference.recordId)) {
      return { ...reference, valid: false, reason: 'record_not_in_batch' };
    }
    if (records.get(reference.recordId) !== reference.feedbackId) {
      return { ...reference, valid: false, reason: 'feedback_id_mismatch' };
    }
    return { ...reference, valid: true };
  });
}
