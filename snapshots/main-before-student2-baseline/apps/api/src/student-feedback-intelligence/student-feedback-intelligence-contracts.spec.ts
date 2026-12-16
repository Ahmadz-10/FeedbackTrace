import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  ASPECT_TAXONOMY,
  REASON_CATEGORIES,
  analysisStatusSchema,
  aspectCodeSchema,
  approvedFeedbackFindingSchema,
  batchStatusSchema,
  feedbackCsvRowSchema,
  importBatchSchema,
  reasonCategorySchema,
  sentimentSchema,
  studentFeedbackIntelligenceApprovedFindingSchema,
  studentFeedbackIntelligenceReviewSchema,
} from '@feedbacktrace/contracts';
import { ImportBatchDto, ReviewFindingDto } from './student-feedback-intelligence.dto.js';

function dtoErrors<T extends object>(type: new () => T, input: Record<string, unknown>) {
  return validateSync(plainToInstance(type, input), { whitelist: true });
}

describe('Student 2 shared Zod contracts', () => {
  it('keeps the documented aspect and reason taxonomies unique and complete', () => {
    expect(ASPECT_TAXONOMY).toHaveLength(10);
    expect(new Set(ASPECT_TAXONOMY.map((item) => item.code)).size).toBe(10);
    expect(REASON_CATEGORIES).toHaveLength(11);
    expect(new Set(REASON_CATEGORIES).size).toBe(11);
    expect(aspectCodeSchema.safeParse('service_speed').success).toBe(true);
    expect(aspectCodeSchema.safeParse('unknown_aspect').success).toBe(false);
    expect(reasonCategorySchema.safeParse('long_waiting_time').success).toBe(true);
    expect(reasonCategorySchema.safeParse('invented_reason').success).toBe(false);
  });

  it('accepts optional CSV identifiers and preserves intentionally blank comments', () => {
    expect(feedbackCsvRowSchema.safeParse({
      feedback_id: 'F-1', question_id: 'Q-1', comment_text: '',
    }).success).toBe(true);
    expect(feedbackCsvRowSchema.safeParse({
      feedback_id: ' ', question_id: 'Q-1', comment_text: 'hello',
    }).success).toBe(true);
    expect(feedbackCsvRowSchema.safeParse({
      comment_text: 'comments-only dataset row',
    }).success).toBe(true);
    expect(feedbackCsvRowSchema.safeParse({
      feedback_id: 'F-1', question_id: 'Q-1', comment_text: 'x'.repeat(20001),
    }).success).toBe(false);
  });

  it('validates import options and their numeric limits', () => {
    expect(importBatchSchema.safeParse({ allowProposedAspects: true, maxAspectsPerFeedback: 10 }).success).toBe(true);
    expect(importBatchSchema.safeParse({ maxAspectsPerFeedback: 11 }).success).toBe(false);
    expect(importBatchSchema.safeParse({ allowProposedAspects: 'yes' }).success).toBe(false);
  });

  it('accepts only documented sentiment, batch, and analysis statuses', () => {
    for (const value of ['positive', 'negative', 'neutral', 'mixed']) {
      expect(sentimentSchema.safeParse(value).success).toBe(true);
    }
    expect(batchStatusSchema.safeParse('partially_completed').success).toBe(true);
    expect(batchStatusSchema.safeParse('queued').success).toBe(false);
    expect(analysisStatusSchema.safeParse('skipped').success).toBe(true);
    expect(analysisStatusSchema.safeParse('queued').success).toBe(false);
  });

  it('enforces review action cross-field rules', () => {
    expect(studentFeedbackIntelligenceReviewSchema.safeParse({ action: 'approve' }).success).toBe(true);
    expect(studentFeedbackIntelligenceReviewSchema.safeParse({ action: 'edit', issueTitle: 'Updated title' }).success).toBe(true);
    expect(studentFeedbackIntelligenceReviewSchema.safeParse({ action: 'edit' }).success).toBe(false);
    expect(studentFeedbackIntelligenceReviewSchema.safeParse({ action: 'approve', issueTitle: 'Not allowed' }).success).toBe(false);
  });

  it('keeps the Student 2 approved payload compatible with Task B input', () => {
    const approved = {
      findingId: 'FND-1',
      reviewStatus: 'approved',
      aspectCode: 'service_speed',
      issueTitle: 'Long waiting time',
      issueSummary: 'Students report long queues at the service desk.',
      uniqueFeedbackCount: 1,
      sentimentDistribution: { positive: 0, negative: 1, neutral: 0, mixed: 0 },
    };
    expect(studentFeedbackIntelligenceApprovedFindingSchema.safeParse(approved).success).toBe(true);
    expect(approvedFeedbackFindingSchema.safeParse(approved).success).toBe(true);
    expect(studentFeedbackIntelligenceApprovedFindingSchema.safeParse({ ...approved, reviewStatus: 'pending_review' }).success).toBe(false);
  });
});

describe('Student 2 NestJS DTO validation', () => {
  it('transforms form-data boolean strings but rejects unsupported values', () => {
    expect(dtoErrors(ImportBatchDto, { allowProposedAspects: 'true' })).toHaveLength(0);
    expect(dtoErrors(ImportBatchDto, { allowProposedAspects: 'false' })).toHaveLength(0);
    expect(dtoErrors(ImportBatchDto, { allowProposedAspects: 'yes' }).length).toBeGreaterThan(0);
  });

  it('transforms the aspect limit to a number and enforces bounds', () => {
    expect(dtoErrors(ImportBatchDto, { maxAspectsPerFeedback: '5' })).toHaveLength(0);
    expect(dtoErrors(ImportBatchDto, { maxAspectsPerFeedback: '0' }).length).toBeGreaterThan(0);
    expect(dtoErrors(ImportBatchDto, { maxAspectsPerFeedback: '11' }).length).toBeGreaterThan(0);
  });

  it('rejects edit without a changed title or summary', () => {
    expect(dtoErrors(ReviewFindingDto, { action: 'edit' }).length).toBeGreaterThan(0);
    expect(dtoErrors(ReviewFindingDto, { action: 'edit', issueTitle: '   ' }).length).toBeGreaterThan(0);
    expect(dtoErrors(ReviewFindingDto, { action: 'edit', issueSummary: 'Corrected summary' })).toHaveLength(0);
  });

  it('rejects title/summary fields on approve and reject actions', () => {
    expect(dtoErrors(ReviewFindingDto, { action: 'approve', issueTitle: 'Change' }).length).toBeGreaterThan(0);
    expect(dtoErrors(ReviewFindingDto, { action: 'reject', issueSummary: 'Change' }).length).toBeGreaterThan(0);
    expect(dtoErrors(ReviewFindingDto, { action: 'approve', note: 'Evidence reviewed' })).toHaveLength(0);
  });
});
