import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { StudentFeedbackIntelligenceService } from './student-feedback-intelligence.service.js';

function setup() {
  const batch = {
    id: 7,
    batchCode: 'BATCH-TEST',
    title: 'Test batch',
    source: 'csv_import',
    status: 'pending',
    aiJobId: 'job-7',
    updatedAt: new Date('2026-11-30T00:00:00.000Z'),
    options: {},
    records: [],
  };
  const tx = {
    consolidatedFinding: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(13),
      findUnique: vi.fn().mockResolvedValue({
        id: 11,
        findingCode: 'FND-TEST',
        reviewStatus: 'pending_review',
        issueTitle: 'Old title',
        issueSummary: 'Old summary',
      }),
      update: vi.fn().mockImplementation(async ({ data }) => ({
        id: 11, findingCode: 'FND-TEST', ...data,
      })),
    },
    findingReview: {
      create: vi.fn().mockResolvedValue({ id: 22, action: 'approve', newStatus: 'approved' }),
    },
    feedbackAnalysis: {
      findUnique: vi.fn().mockResolvedValue({
        id: 15,
        findingRelationship: {
          type: 'expanded',
          explanation: 'The issue persists and affects more users.',
          evidenceQuote: 'Students still cannot access the portal.',
          reviewRequired: true,
        },
      }),
      update: vi.fn().mockImplementation(async ({ data }) => ({ id: 15, ...data })),
    },
    findingRelationshipReview: {
      create: vi.fn().mockResolvedValue({ id: 31, action: 'reclassify', previousType: 'expanded', newType: 'resolved' }),
    },
  };
  const prisma = {
    feedbackBatch: {
      create: vi.fn().mockResolvedValue({ ...batch, _count: { records: 2 } }),
      findUnique: vi.fn().mockResolvedValue(batch),
      findMany: vi.fn().mockResolvedValue([batch]),
      count: vi.fn().mockResolvedValue(41),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue(batch),
      delete: vi.fn().mockResolvedValue(batch),
    },
    findingReview: { count: vi.fn().mockResolvedValue(0) },
    feedbackRecord: { count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) },
    consolidatedFinding: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(13),
      findUnique: vi.fn().mockResolvedValue({
        id: 11,
        findingCode: 'FND-TEST',
        reviewStatus: 'pending_review',
        issueTitle: 'Old title',
        issueSummary: 'Old summary',
      }),
    },
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
  };
  const queue = {
    add: vi.fn().mockImplementation(async (_name: string, _data: unknown, options: { jobId?: string }) => ({ id: options.jobId ?? 'job-7' })),
    getJob: vi.fn(),
  };
  const service = new StudentFeedbackIntelligenceService(prisma as never, {} as never, queue as never);
  return { service, prisma, queue, tx, batch };
}

function setupRunBatch(records: Array<{
  id: number;
  feedbackId: string;
  commentText: string;
  languageHint?: string | null;
  ratingScore?: number | null;
  ratingScaleMin?: number | null;
  ratingScaleMax?: number | null;
  responseStage?: string | null;
  formId?: string | null;
  respondentGroup?: string | null;
  questionText?: string | null;
  diagnosticDimension?: string | null;
  relatedFindingCode?: string | null;
}>, analyzeComment: (text: string, options?: any) => Promise<any>) {
  const tx = {
    feedbackAnalysis: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn().mockResolvedValue({ id: 1 }),
    },
    consolidatedFinding: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn().mockResolvedValue({ id: 501 }),
    },
    feedbackRecord: { update: vi.fn().mockResolvedValue({}) },
    findingFeedback: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    feedbackBatch: { update: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    feedbackBatch: {
      findUnique: vi.fn().mockResolvedValue({
        id: 7, status: 'pending', options: { allowProposedAspects: false, maxAspectsPerFeedback: 5 }, records,
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
    },
    findingReview: { count: vi.fn().mockResolvedValue(0) },
    consolidatedFinding: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
  };
  const analysis = { analyzeComment: vi.fn(analyzeComment) };
  const service = new StudentFeedbackIntelligenceService(prisma as never, analysis as never, {} as never);
  return { service, prisma, analysis, tx };
}

describe('Student 2 service orchestration', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects invalid CSV before creating a batch or queue job', async () => {
    const { service, prisma, queue } = setup();
    await expect(service.importCsv(Buffer.from('feedback_id,question_id\nF-1,Q-1'), 'bad.csv', {}, 3))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.feedbackBatch.create).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('imports comment-only CSV and generates traceable feedback identifiers', async () => {
    const { service, prisma, queue } = setup();
    const csv = Buffer.from('comment_text\nAntrian lama\nPetugas ramah');
    const result = await service.importCsv(csv, 'comments-only.csv', {}, 3);

    const createdBatch = prisma.feedbackBatch.create.mock.calls[0][0];
    const importedRecords = createdBatch.data.records.createMany.data;
    expect(importedRecords).toHaveLength(2);
    expect(importedRecords[0]).toMatchObject({
      feedbackIdGenerated: true,
      questionId: null,
      commentText: 'Antrian lama',
      normalizedText: 'Antrian lama',
    });
    expect(importedRecords[0].feedbackId).toMatch(/^AUTO-/);
    expect(importedRecords[1].feedbackId).toMatch(/^AUTO-/);
    expect(importedRecords[1].feedbackId).not.toBe(importedRecords[0].feedbackId);
    expect(result).toMatchObject({ status: 'pending', feedbackCount: 2 });
    expect(queue.add).toHaveBeenCalledOnce();
  });

  it('persists a valid import and queues its analysis job', async () => {
    const { service, prisma, queue } = setup();
    const csv = Buffer.from('feedback_id,question_id,comment_text\nF-1,Q-1,"  Antrian   lama  "\nF-2,Q-1,Petugas ramah');
    const result = await service.importCsv(csv, 'students.csv', { title: 'November feedback' }, 3);

    expect(prisma.feedbackBatch.create).toHaveBeenCalledOnce();
    const createdBatch = prisma.feedbackBatch.create.mock.calls[0][0];
    expect(createdBatch.data.records.createMany.data[0]).toMatchObject({
      commentText: '  Antrian   lama  ',
      normalizedText: 'Antrian lama',
    });
    const plannedJobId = createdBatch.data.aiJobId;
    expect(plannedJobId).toMatch(/^student-feedback-intelligence-batch-/);
    expect(queue.add).toHaveBeenCalledWith('analyze-batch', { batchId: 7 }, expect.objectContaining({ jobId: plannedJobId }));
    expect(prisma.feedbackBatch.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 7, status: 'queueing' },
      data: { status: 'pending' },
    }));
    expect(prisma.feedbackBatch.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 7, status: 'queueing' }, data: { status: 'pending' },
    }));
    expect(result).toMatchObject({ batchId: 7, status: 'pending', feedbackCount: 2, jobId: plannedJobId });
  });

  it('persists survey context and per-record rating/form metadata without changing comment text', async () => {
    const { service, prisma } = setup();
    const csv = Buffer.from(
      'feedback_id,comment_text,rating_score,rating_scale_min,rating_scale_max,response_stage,form_id,respondent_group\n' +
      'F-9,"Antrean cukup lama",8,0,10,follow_up,FORM-2C,affected_students',
    );
    await service.importCsv(csv, 'follow-up.csv', {
      surveyPeriod: '2026/2027 Genap',
      serviceDomain: 'Layanan Unit',
      taxonomyVersion: 'taxonomy-v1',
    }, 3);

    const created = prisma.feedbackBatch.create.mock.calls[0][0].data;
    expect(created).toMatchObject({
      surveyPeriod: '2026/2027 Genap',
      serviceDomain: 'Layanan Unit',
      taxonomyVersion: 'taxonomy-v1',
    });
    expect(created.records.createMany.data[0]).toMatchObject({
      feedbackId: 'F-9',
      commentText: 'Antrean cukup lama',
      ratingScore: 8,
      ratingScaleMin: 0,
      ratingScaleMax: 10,
      responseStage: 'follow_up',
      formId: 'FORM-2C',
      respondentGroup: 'affected_students',
    });
  });

  it('keeps the imported batch and marks it failed when queueing fails', async () => {
    const { service, prisma, queue } = setup();
    queue.add.mockRejectedValueOnce(new Error('Redis unavailable'));
    const csv = Buffer.from('feedback_id,question_id,comment_text\nF-1,Q-1,Antrian lama');
    const result = await service.importCsv(csv, 'students.csv', {}, 3);

    expect(prisma.feedbackBatch.create).toHaveBeenCalledOnce();
    expect(prisma.feedbackBatch.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 7 },
      data: expect.objectContaining({ status: 'failed', finishedAt: expect.any(Date) }),
    }));
    expect(result).toMatchObject({ batchId: 7, status: 'failed', queueError: expect.stringContaining('Retry') });
  });

  it('returns paginated batches with server-side status and search filters', async () => {
    const { service, prisma } = setup();
    const result = await service.listBatches({ page: 2, pageSize: 10, search: 'november', status: 'failed' });
    expect(prisma.feedbackBatch.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 10,
      take: 10,
      where: expect.objectContaining({
        status: 'failed',
        OR: expect.arrayContaining([
          expect.objectContaining({ batchCode: expect.objectContaining({ contains: 'november' }) }),
        ]),
      }),
    }));
    expect(result).toMatchObject({ page: 2, pageSize: 10, total: 41, totalPages: 5 });
  });

  it('deletes an inactive failed batch and removes its terminal BullMQ job', async () => {
    const { service, prisma, queue, batch } = setup();
    prisma.feedbackBatch.findUnique.mockResolvedValueOnce({
      ...batch, status: 'failed', _count: { records: 2, findings: 1 },
    });
    const remove = vi.fn().mockResolvedValue(undefined);
    const getState = vi.fn().mockResolvedValue('failed');
    queue.getJob.mockResolvedValueOnce({ getState, remove });

    const result = await service.deleteBatch(7);

    expect(queue.getJob).toHaveBeenCalledWith('job-7');
    expect(getState).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
    expect(prisma.feedbackBatch.delete).toHaveBeenCalledWith({ where: { id: 7 } });
    expect(result).toEqual({
      batchId: 7, batchCode: 'BATCH-TEST', deleted: true,
      deletedRecords: 2, deletedFindings: 1,
    });
  });

  it('does not delete a batch while its status is active', async () => {
    const { service, prisma, queue } = setup();
    await expect(service.deleteBatch(7)).rejects.toBeInstanceOf(ConflictException);
    expect(queue.getJob).not.toHaveBeenCalled();
    expect(prisma.feedbackBatch.delete).not.toHaveBeenCalled();
  });

  it('deletes a batch even when its findings have been approved or reviewed', async () => {
    const { service, prisma, queue, batch } = setup();
    prisma.feedbackBatch.findUnique.mockResolvedValueOnce({
      ...batch, status: 'completed', _count: { records: 2, findings: 1 },
    });
    // Simulate an approval/review row that previously blocked deletion.
    prisma.findingReview.count.mockResolvedValueOnce(1);

    const result = await service.deleteBatch(7);

    expect(queue.getJob).toHaveBeenCalledWith('job-7');
    expect(prisma.findingReview.count).not.toHaveBeenCalled();
    expect(prisma.feedbackBatch.delete).toHaveBeenCalledWith({ where: { id: 7 } });
    expect(result).toEqual({
      batchId: 7, batchCode: 'BATCH-TEST', deleted: true,
      deletedRecords: 2, deletedFindings: 1,
    });
  });

  it('does not delete a batch whose BullMQ job is still queued or running', async () => {
    const { service, prisma, queue, batch } = setup();
    prisma.feedbackBatch.findUnique.mockResolvedValueOnce({ ...batch, status: 'failed' });
    const remove = vi.fn();
    queue.getJob.mockResolvedValueOnce({
      getState: vi.fn().mockResolvedValue('waiting'),
      remove,
    });

    await expect(service.deleteBatch(7)).rejects.toBeInstanceOf(ConflictException);
    expect(remove).not.toHaveBeenCalled();
    expect(prisma.feedbackBatch.delete).not.toHaveBeenCalled();
  });

  it('reports a missing batch during deletion', async () => {
    const { service, prisma } = setup();
    prisma.feedbackBatch.findUnique.mockResolvedValueOnce(null);
    await expect(service.deleteBatch(999)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.feedbackBatch.delete).not.toHaveBeenCalled();
  });

  it('returns paginated findings with review and aspect filters', async () => {
    const { service, prisma } = setup();
    const result = await service.listFindings({ page: 3, pageSize: 5, reviewStatus: 'approved', aspectCode: 'service_speed', search: 'queue' });
    expect(prisma.consolidatedFinding.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 10,
      take: 5,
      where: expect.objectContaining({
        reviewStatus: 'approved',
        aspectCode: 'service_speed',
        OR: expect.any(Array),
      }),
    }));
    expect(result).toMatchObject({ page: 3, pageSize: 5, total: 13, totalPages: 3 });
  });

  it('returns aggregate workspace counts independent of the current list page', async () => {
    const { service, prisma } = setup();
    prisma.feedbackBatch.count.mockResolvedValueOnce(4).mockResolvedValueOnce(2);
    prisma.feedbackRecord.count.mockResolvedValue(80);
    prisma.consolidatedFinding.count.mockReset()
      .mockResolvedValueOnce(13)
      .mockResolvedValueOnce(6);
    await expect(service.getOverview()).resolves.toEqual({
      batches: 4, feedbackRecords: 80, findings: 13, pendingReview: 6, activeBatches: 2,
    });
  });

  it('exports only staff-approved findings for adaptive form generation', async () => {
    const { service, prisma } = setup();
    prisma.consolidatedFinding.findMany.mockResolvedValueOnce([{
      findingCode: 'FND-APPROVED',
      reviewStatus: 'approved',
      aspectCode: 'service_speed',
      issueTitle: 'Long queues',
      issueSummary: 'Students report long waiting times.',
      uniqueFeedbackCount: 2,
      sentimentDistribution: { positive: 0, negative: 2, neutral: 0, mixed: 0 },
    }]);
    const result = await service.listApprovedFindingsForFormGeneration();
    expect(prisma.consolidatedFinding.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { reviewStatus: 'approved' },
    }));
    expect(result).toMatchObject({
      contract: 'approvedFeedbackFindingSchema@1.0',
      count: 1,
      findings: [{ findingId: 'FND-APPROVED', reviewStatus: 'approved', uniqueFeedbackCount: 2 }],
    });
  });

  it('does not enqueue a second job while a batch already has an active job', async () => {
    const { service, queue } = setup();
    queue.getJob.mockResolvedValue({
      id: 'job-7',
      getState: vi.fn().mockResolvedValue('waiting'),
    });
    const result = await service.enqueueBatch(7);
    expect(result).toMatchObject({ batchId: 7, jobId: 'job-7', status: 'pending', alreadyQueued: true });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('reuses a preallocated active BullMQ job when a batch is still queueing', async () => {
    const { service, prisma, queue, batch } = setup();
    const existing = { ...batch, status: 'queueing', aiJobId: 'student-feedback-intelligence-batch-durable' };
    prisma.feedbackBatch.findUnique.mockResolvedValueOnce(existing);
    queue.getJob.mockResolvedValueOnce({
      id: 'student-feedback-intelligence-batch-durable',
      getState: vi.fn().mockResolvedValue('waiting'),
    });
    const result = await service.enqueueBatch(7);
    expect(result).toMatchObject({
      batchId: 7, jobId: 'student-feedback-intelligence-batch-durable', status: 'queueing', alreadyQueued: true,
    });
    expect(queue.add).not.toHaveBeenCalled();
    expect(prisma.feedbackBatch.updateMany).not.toHaveBeenCalled();
  });

  it('recovers a stale queueing claim left by a crashed API request', async () => {
    const { service, prisma, queue, batch } = setup();
    prisma.feedbackBatch.findUnique
      .mockResolvedValueOnce({ ...batch, status: 'queueing', updatedAt: new Date(Date.now() - 120_000) })
      .mockResolvedValueOnce({ ...batch, status: 'pending', aiJobId: 'job-7' });
    const result = await service.enqueueBatch(7);
    expect(queue.add).toHaveBeenCalledOnce();
    expect(prisma.feedbackBatch.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 7, updatedAt: expect.any(Date), status: 'queueing' },
    }));
    const persistedJobId = prisma.feedbackBatch.updateMany.mock.calls.find((call) =>
      (call[0] as { data?: { aiJobId?: string } }).data?.aiJobId,
    )?.[0].data.aiJobId;
    expect(persistedJobId).toMatch(/^student-feedback-intelligence-batch-/);
    expect(queue.add).toHaveBeenCalledWith('analyze-batch', { batchId: 7 }, expect.objectContaining({ jobId: persistedJobId }));
    expect(result).toMatchObject({ batchId: 7, status: 'pending', jobId: persistedJobId });
  });

  it('does not create duplicate retry jobs when another request owns queueing', async () => {
    const { service, prisma, queue, batch } = setup();
    const original = { ...batch, status: 'failed' };
    const latest = { ...batch, status: 'queueing', aiJobId: null };
    prisma.feedbackBatch.findUnique.mockResolvedValueOnce(original).mockResolvedValueOnce(latest);
    prisma.feedbackBatch.updateMany.mockResolvedValueOnce({ count: 0 });
    const result = await service.enqueueBatch(7);
    expect(result).toMatchObject({ batchId: 7, status: 'queueing', alreadyQueued: true });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('marks a batch failed and reports Redis queue failure during retry', async () => {
    const { service, prisma, queue } = setup();
    prisma.feedbackBatch.findUnique.mockResolvedValueOnce({ id: 7, status: 'failed', updatedAt: new Date() });
    queue.add.mockRejectedValueOnce(new Error('Redis unavailable'));
    await expect(service.enqueueBatch(7)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.feedbackBatch.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 7, status: 'queueing' },
      data: expect.objectContaining({ status: 'failed', finishedAt: expect.any(Date) }),
    }));
  });

  it('reports a missing batch and blocks re-analysis after staff review', async () => {
    const { service, prisma, queue } = setup();
    prisma.feedbackBatch.findUnique.mockResolvedValueOnce(null);
    await expect(service.enqueueBatch(999)).rejects.toBeInstanceOf(NotFoundException);

    prisma.feedbackBatch.findUnique.mockResolvedValueOnce({
      id: 7, status: 'completed', aiJobId: null,
    });
    prisma.findingReview.count.mockResolvedValueOnce(1);
    await expect(service.enqueueBatch(7)).rejects.toBeInstanceOf(ConflictException);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('stores staff relationship reclassification and immutable audit metadata', async () => {
    const { service, prisma, tx } = setup();
    const result = await service.reviewFindingRelationship(91, {
      action: 'reclassify',
      relationshipType: 'resolved',
      note: 'Verified closure evidence with the service owner.',
    }, 8);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.feedbackAnalysis.findUnique).toHaveBeenCalledWith({
      where: { feedbackRecordId: 91 },
      select: { id: true, findingRelationship: true },
    });
    expect(tx.feedbackAnalysis.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 15 },
      data: { findingRelationship: expect.objectContaining({
        type: 'resolved',
        reviewStatus: 'reclassified',
        reviewRequired: false,
        reviewNote: 'Verified closure evidence with the service owner.',
      }) },
    }));
    expect(tx.findingRelationshipReview.create).toHaveBeenCalledWith({
      data: {
        feedbackAnalysisId: 15,
        reviewerId: 8,
        action: 'reclassify',
        previousType: 'expanded',
        newType: 'resolved',
        note: 'Verified closure evidence with the service owner.',
      },
    });
    expect(result.review.id).toBe(31);
  });

  it('does not allow a second final decision on a reviewed relationship', async () => {
    const { service, tx } = setup();
    tx.feedbackAnalysis.findUnique.mockResolvedValueOnce({
      id: 15, findingRelationship: { type: 'confirmed', reviewStatus: 'accepted' },
    });
    await expect(service.reviewFindingRelationship(91, { action: 'reject' }, 8))
      .rejects.toBeInstanceOf(ConflictException);
    expect(tx.feedbackAnalysis.update).not.toHaveBeenCalled();
    expect(tx.findingRelationshipReview.create).not.toHaveBeenCalled();
  });

  it('records staff approval and changes the finding status transactionally', async () => {
    const { service, prisma, tx } = setup();
    const result = await service.reviewFinding('FND-TEST', { action: 'approve', note: 'Verified evidence.' }, 3);

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.consolidatedFinding.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 11 },
      data: expect.objectContaining({ reviewStatus: 'approved' }),
    }));
    expect(tx.findingReview.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ findingId: 11, reviewerId: 3, action: 'approve', newStatus: 'approved' }),
    }));
    expect(result.finding.reviewStatus).toBe('approved');
  });

  it('rejects a no-op edit instead of adding a misleading review entry', async () => {
    const { service, tx } = setup();
    await expect(service.reviewFinding('FND-TEST', {
      action: 'edit', issueTitle: 'Old title',
    }, 3)).rejects.toThrow(BadRequestException);
    expect(tx.consolidatedFinding.update).not.toHaveBeenCalled();
    expect(tx.findingReview.create).not.toHaveBeenCalled();
  });
  it('returns idempotently when BullMQ redelivers a batch already completed', async () => {
    const { service, prisma, analysis } = setupRunBatch(
      [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' }],
      async () => ({ mentions: [], qualityFlags: [], modelId: 'test-model' }),
    );
    prisma.feedbackBatch.findUnique.mockResolvedValueOnce({
      id: 7, status: 'completed', records: [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' }],
    });
    const result = await service.runBatch(7);
    expect(result).toMatchObject({ batchId: 7, status: 'completed', alreadyCompleted: true });
    expect(prisma.feedbackBatch.updateMany).not.toHaveBeenCalled();
    expect(analysis.analyzeComment).not.toHaveBeenCalled();
  });

  it('marks the batch failed when an unexpected pre-transaction progress write fails', async () => {
    const { service, prisma } = setupRunBatch(
      [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' }],
      async () => ({ mentions: [], qualityFlags: [], modelId: 'test-model' }),
    );
    prisma.feedbackBatch.update.mockRejectedValue(new Error('progress database error'));
    await expect(service.runBatch(7)).rejects.toThrow('progress database error');
    expect(prisma.feedbackBatch.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id: 7, status: 'processing' },
      data: expect.objectContaining({ status: 'failed', finishedAt: expect.any(Date) }),
    }));
  });

  it('does not start a second worker when another worker already claimed the batch', async () => {
    const { service, prisma, analysis } = setupRunBatch(
      [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' }],
      async () => ({ mentions: [], qualityFlags: [], modelId: 'test-model' }),
    );
    prisma.feedbackBatch.updateMany.mockResolvedValueOnce({ count: 0 });
    let batchReads = 0;
    prisma.feedbackBatch.findUnique.mockImplementation(async () => {
      batchReads += 1;
      return batchReads === 1
        ? {
            id: 7, status: 'pending',
            options: { allowProposedAspects: false, maxAspectsPerFeedback: 5 },
            records: [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' }],
          }
        : {
            id: 7, status: 'processing',
            records: [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' }],
          };
    });
    const result = await service.runBatch(7);
    expect(result).toMatchObject({ status: 'processing', alreadyRunning: true });
    expect(analysis.analyzeComment).not.toHaveBeenCalled();
  });

  it('persists progress snapshots while records are processed', async () => {
    const { service, prisma } = setupRunBatch([
      { id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' },
      { id: 2, feedbackId: 'F-2', commentText: '' },
    ], async () => ({ mentions: [], qualityFlags: [], modelId: 'test-model' }));
    await service.runBatch(7);
    expect(prisma.feedbackBatch.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { stats: expect.objectContaining({
        totalFeedbacks: 2, processedFeedbacks: 1, progressPercent: 50,
      }) },
    }));
    expect(prisma.feedbackBatch.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { stats: expect.objectContaining({
        totalFeedbacks: 2, processedFeedbacks: 2, progressPercent: 100,
      }) },
    }));
  });

  it('marks a batch failed and rethrows when the persistence transaction rolls back', async () => {
    const { service, prisma, tx } = setupRunBatch([
      { id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' },
    ], async () => ({ mentions: [], qualityFlags: [], modelId: 'test-model' }));
    tx.feedbackAnalysis.create.mockRejectedValueOnce(new Error('database write failed'));
    await expect(service.runBatch(7)).rejects.toThrow('database write failed');
    expect(prisma.feedbackBatch.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'failed', finishedAt: expect.any(Date) }),
    }));
  });

  it('retries one failed record analysis without retrying the whole batch', async () => {
    let calls = 0;
    const mention = {
      aspectCode: 'service_speed', isProposedAspect: false, sentiment: 'negative',
      reasonType: 'dissatisfaction_driver', reasonCategory: 'long_waiting_time',
      evidence: [{ quote: 'Antrian sangat lama', startChar: 0, endChar: 19, status: 'valid' }],
    };
    const { service, analysis, tx } = setupRunBatch(
      [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian sangat lama' }],
      async () => {
        calls += 1;
        if (calls === 1) throw new Error('Temporary provider failure');
        return { mentions: [mention], qualityFlags: [], modelId: 'test-model' };
      },
    );

    const result = await service.runBatch(7);
    expect(analysis.analyzeComment).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ status: 'completed', analyzed: 1, failed: 0, findings: 1 });
    expect(tx.feedbackAnalysis.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ qualityFlags: ['analysis_retried'] }),
    }));
  });


  it('retries evidence that does not match the source before accepting the record', async () => {
    let calls = 0;
    const { service, analysis, tx } = setupRunBatch(
      [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' }],
      async () => {
        calls += 1;
        return calls === 1
          ? {
              mentions: [{
                aspectCode: 'service_speed', isProposedAspect: false, sentiment: 'negative',
                reasonType: 'dissatisfaction_driver', reasonCategory: 'long_waiting_time',
                evidence: [{ quote: 'kalimat palsu', startChar: null, endChar: null, status: 'invalid' }],
              }],
              qualityFlags: ['invalid_evidence'], modelId: 'test-model',
            }
          : {
              mentions: [{
                aspectCode: 'service_speed', isProposedAspect: false, sentiment: 'negative',
                reasonType: 'dissatisfaction_driver', reasonCategory: 'long_waiting_time',
                evidence: [{ quote: 'Antrian lama', startChar: 0, endChar: 12, status: 'valid' }],
              }],
              qualityFlags: [], modelId: 'test-model',
            };
      },
    );

    const result = await service.runBatch(7);
    expect(analysis.analyzeComment).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ status: 'completed', findings: 1 });
    expect(tx.feedbackAnalysis.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ qualityFlags: ['analysis_retried'] }),
    }));
  });


  it('passes question context and approved finding context into follow-up analysis and persists the results', async () => {
    const diagnosticFindings = {
      condition: { status: 'stated', value: 'Portal gagal dibuka', evidenceQuote: 'Portal gagal dibuka', reviewRequired: false },
      frequency: { status: 'not_stated', reviewRequired: false },
      impact: { status: 'not_stated', reviewRequired: false },
      reason: { status: 'not_stated', reviewRequired: false },
      resolution_status: { status: 'not_stated', reviewRequired: false },
    };
    const findingRelationship = {
      type: 'confirmed',
      explanation: 'The same portal access issue remains.',
      evidenceQuote: 'Portal gagal dibuka',
      reviewRequired: true,
    };
    const { service, prisma, analysis, tx } = setupRunBatch([{
      id: 91,
      feedbackId: 'FU-CONTEXT-1',
      commentText: 'Portal gagal dibuka',
      responseStage: 'follow_up',
      formId: 'FORM-2A',
      questionText: 'Kendala apa yang masih Anda alami?',
      diagnosticDimension: 'condition',
      relatedFindingCode: 'FND-PORTAL',
    }], async () => ({
      mentions: [],
      qualityFlags: [],
      modelId: 'test-model',
      diagnosticFindings,
      findingRelationship,
    }));
    prisma.consolidatedFinding.findMany.mockResolvedValueOnce([{
      findingCode: 'FND-PORTAL',
      aspectCode: 'digital_service_usability',
      issueTitle: 'Portal sulit diakses',
      issueSummary: 'Mahasiswa melaporkan portal tidak dapat dibuka.',
    }]);

    await service.runBatch(7);

    expect(prisma.consolidatedFinding.findMany).toHaveBeenCalledWith({
      where: { findingCode: { in: ['FND-PORTAL'] }, reviewStatus: 'approved' },
      select: { findingCode: true, aspectCode: true, issueTitle: true, issueSummary: true },
    });
    expect(analysis.analyzeComment).toHaveBeenCalledWith('Portal gagal dibuka', expect.objectContaining({
      questionText: 'Kendala apa yang masih Anda alami?',
      diagnosticDimension: 'condition',
      initialFinding: {
        findingCode: 'FND-PORTAL',
        aspectCode: 'digital_service_usability',
        issueTitle: 'Portal sulit diakses',
        issueSummary: 'Mahasiswa melaporkan portal tidak dapat dibuka.',
      },
    }));
    expect(tx.feedbackAnalysis.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        diagnosticFindings,
        findingRelationship,
      }),
    }));
  });

  it('keeps rating metadata out of the text-analysis model input', async () => {
    const { service, analysis } = setupRunBatch(
      [{
        id: 1,
        feedbackId: 'F-1',
        commentText: 'Antrian lama',
        ratingScore: 2,
        ratingScaleMin: 1,
        ratingScaleMax: 5,
        responseStage: 'initial',
        formId: 'FORM-1',
      }],
      async () => ({ mentions: [], qualityFlags: [], modelId: 'test-model' }),
    );
    await service.runBatch(7);
    expect(analysis.analyzeComment).toHaveBeenCalledWith('Antrian lama', expect.objectContaining({
      allowProposedAspects: false,
      maxAspects: 5,
    }));
    expect(analysis.analyzeComment.mock.calls[0][0]).toBe('Antrian lama');
  });

  it('persists partial failure when one feedback record exhausts its local retry budget', async () => {
    const mention = {
      aspectCode: 'service_speed', isProposedAspect: false, sentiment: 'negative',
      reasonType: 'dissatisfaction_driver', reasonCategory: 'long_waiting_time',
      evidence: [{ quote: 'Antrian lama', startChar: 0, endChar: 12, status: 'valid' }],
    };
    const { service, analysis, tx } = setupRunBatch(
      [
        { id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' },
        { id: 2, feedbackId: 'F-2', commentText: 'Komentar gagal' },
      ],
      async (text) => {
        if (text === 'Komentar gagal') throw new Error('Repeated model error');
        return { mentions: [mention], qualityFlags: [], modelId: 'test-model' };
      },
    );

    const result = await service.runBatch(7);
    expect(analysis.analyzeComment).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({ status: 'partially_completed', analyzed: 1, failed: 1, totalFeedbacks: 2 });
    expect(tx.feedbackBatch.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'partially_completed' }),
    }));
    expect(tx.feedbackAnalysis.create).toHaveBeenCalledTimes(2);
  });


  it('persists reason type and generates a deterministic finding code on re-analysis', async () => {
    const mention = {
      aspectCode: 'service_speed', isProposedAspect: false, sentiment: 'negative',
      reasonType: 'dissatisfaction_driver', reasonCategory: 'long_waiting_time',
      evidence: [{ quote: 'Antrian lama', startChar: 0, endChar: 12, status: 'valid' }],
    };
    const { service, tx } = setupRunBatch(
      [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' }],
      async () => ({ mentions: [mention], qualityFlags: [], modelId: 'test-model' }),
    );

    await service.runBatch(7);
    await service.runBatch(7);
    expect(tx.consolidatedFinding.create).toHaveBeenCalledTimes(2);
    const first = tx.consolidatedFinding.create.mock.calls[0][0].data;
    const second = tx.consolidatedFinding.create.mock.calls[1][0].data;
    expect(first.findingCode).toBe(second.findingCode);
    expect(first.reasonType).toBe('dissatisfaction_driver');
    expect(first.singleFeedbackSupport).toBe(true);
    expect(first.uniqueFeedbackCount).toBe(1);
  });


  it('does not create a consolidated finding from mentions with only invalid evidence', async () => {
    const mention = {
      aspectCode: 'service_speed', isProposedAspect: false, sentiment: 'negative',
      reasonType: 'dissatisfaction_driver', reasonCategory: 'long_waiting_time',
      evidence: [{ quote: 'fabricated quote', startChar: null, endChar: null, status: 'invalid' }],
    };
    const { service, tx } = setupRunBatch(
      [{ id: 1, feedbackId: 'F-1', commentText: 'Antrian lama' }],
      async () => ({ mentions: [mention], qualityFlags: ['invalid_evidence'], modelId: 'test-model' }),
    );

    const result = await service.runBatch(7);
    expect(result.findings).toBe(0);
    expect(tx.consolidatedFinding.create).not.toHaveBeenCalled();
    expect(tx.findingFeedback.createMany).not.toHaveBeenCalled();
  });


  it('builds Problem Identification only from approved initial findings and source metadata', async () => {
    const { service, prisma } = setup();
    prisma.consolidatedFinding.findMany.mockResolvedValueOnce([{
      findingCode: 'FND-APPROVED',
      reviewStatus: 'approved',
      aspectCode: 'service_speed',
      findingType: 'service_weakness',
      issueTitle: 'Long waiting time',
      issueSummary: 'Students report long queues.',
      uniqueFeedbackCount: 1,
      sentimentDistribution: { positive: 0, negative: 1, neutral: 0, mixed: 0 },
      feedbackLinks: [{
        feedbackRecord: {
          feedbackId: 'FB-1',
          responseStage: 'initial',
          formId: 'FORM-1',
          respondentGroup: 'affected_students',
          ratingScore: 2,
          ratingScaleMin: 1,
          ratingScaleMax: 5,
          analysis: {
            aspectMentions: [{
              aspectCode: 'service_speed',
              evidence: [{ id: 31, status: 'valid' }],
            }],
          },
        },
      }],
    }] as never);

    const result = await service.getProblemIdentification(7);
    expect(prisma.consolidatedFinding.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { batchId: 7, reviewStatus: 'approved' },
    }));
    expect(result).toMatchObject({
      totalApprovedFindings: 1,
      followUpCriteriaCount: 1,
      items: [{
        findingId: 'FND-APPROVED',
        status: 'follow_up_recommended',
        targetCriteria: {
          findingIds: ['FND-APPROVED'],
          targetGroups: ['affected_students'],
        },
        supportingEvidenceIds: [31],
      }],
    });
  });



  it('validates linked follow-up imports against staff-approved initial findings', async () => {
    const { service, prisma } = setup();
    prisma.consolidatedFinding.findMany.mockResolvedValueOnce([{ findingCode: 'FND-APPROVED' }] as never);
    const csv = Buffer.from(
      'feedback_id,comment_text,response_stage,form_id,related_finding_code\n' +
      'FU-1,"Antrean masih lama",follow_up,FORM-2A,FND-APPROVED',
    );
    await service.importCsv(csv, 'follow-up.csv', {}, 3);
    expect(prisma.consolidatedFinding.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        findingCode: { in: ['FND-APPROVED'] },
        reviewStatus: 'approved',
        feedbackLinks: {
          some: { feedbackRecord: { OR: [{ responseStage: 'initial' }, { formId: 'FORM-1' }] } },
        },
      }),
    }));
    expect(prisma.feedbackBatch.create.mock.calls[0][0].data.records.createMany.data[0].relatedFindingCode).toBe('FND-APPROVED');
  });

  it('rejects follow-up imports that reference missing or unapproved findings', async () => {
    const { service, prisma } = setup();
    prisma.consolidatedFinding.findMany.mockResolvedValueOnce([]);
    const csv = Buffer.from(
      'feedback_id,comment_text,response_stage,form_id,related_finding_code\n' +
      'FU-1,"Antrean masih lama",follow_up,FORM-2A,FND-NOT-APPROVED',
    );
    await expect(service.importCsv(csv, 'follow-up.csv', {}, 3)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.feedbackBatch.create).not.toHaveBeenCalled();
  });

  it('returns a follow-up comparison linked to approved initial findings', async () => {
    const { service, prisma } = setup();
    prisma.feedbackRecord.findMany.mockResolvedValueOnce([{
      feedbackId: 'FU-1',
      responseStage: 'follow_up',
      formId: 'FORM-2A',
      respondentGroup: 'affected_students',
      relatedFindingCode: 'FND-APPROVED',
      analysis: {
        aspectMentions: [{
          aspectCode: 'service_speed',
          sentiment: 'negative',
          reasonCategory: 'long_waiting_time',
          evidence: [{ id: 51, status: 'valid' }],
        }],
      },
    }] as never);
    prisma.consolidatedFinding.findMany.mockResolvedValueOnce([{
      findingCode: 'FND-APPROVED',
      reviewStatus: 'approved',
      issueTitle: 'Long waiting time',
      issueSummary: 'Initial batch issue.',
      aspectCode: 'service_speed',
      findingType: 'service_weakness',
      sentimentDistribution: { positive: 0, negative: 3, neutral: 0, mixed: 0 },
      uniqueFeedbackCount: 3,
    }] as never);
    const result = await service.getFollowUpAssessment(7);
    expect(result).toMatchObject({
      totalFollowUpResponses: 1,
      linkedAssessmentCount: 1,
      linkedAssessments: [{
        initialFinding: { findingCode: 'FND-APPROVED' },
        observedFollowUpSignal: 'issue_persists_signal',
        supportingEvidenceIds: [51],
      }],
    });
  });


});
