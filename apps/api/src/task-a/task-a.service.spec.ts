import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { TaskAService } from './task-a.service.js';

function setup() {
  const batch = {
    id: 7,
    batchCode: 'BATCH-TEST',
    title: 'Test batch',
    source: 'csv_import',
    status: 'pending',
    aiJobId: 'job-7',
    options: {},
    records: [],
  };
  const tx = {
    consolidatedFinding: {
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
  };
  const prisma = {
    feedbackBatch: {
      create: vi.fn().mockResolvedValue({ ...batch, _count: { records: 2 } }),
      findUnique: vi.fn().mockResolvedValue(batch),
      update: vi.fn().mockResolvedValue(batch),
    },
    findingReview: { count: vi.fn().mockResolvedValue(0) },
    consolidatedFinding: {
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
    add: vi.fn().mockResolvedValue({ id: 'job-7' }),
    getJob: vi.fn(),
  };
  const service = new TaskAService(prisma as never, {} as never, queue as never);
  return { service, prisma, queue, tx, batch };
}

describe('Task A service orchestration', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects invalid CSV before creating a batch or queue job', async () => {
    const { service, prisma, queue } = setup();
    await expect(service.importCsv(Buffer.from('feedback_id,comment_text\nF-1,hello'), 'bad.csv', {}, 3))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.feedbackBatch.create).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('persists a valid import and queues its analysis job', async () => {
    const { service, prisma, queue } = setup();
    const csv = Buffer.from('feedback_id,question_id,comment_text\nF-1,Q-1,"  Antrian   lama  "\\nF-2,Q-1,Petugas ramah');
    const result = await service.importCsv(csv, 'students.csv', { title: 'November feedback' }, 3);

    expect(prisma.feedbackBatch.create).toHaveBeenCalledOnce();
    const createdBatch = prisma.feedbackBatch.create.mock.calls[0][0];
    expect(createdBatch.data.records.createMany.data[0]).toMatchObject({
      commentText: '  Antrian   lama  ',
      normalizedText: 'Antrian lama',
    });
    expect(queue.add).toHaveBeenCalledWith('analyze-batch', { batchId: 7 }, expect.objectContaining({ jobId: 'task-a-batch-7' }));
    expect(prisma.feedbackBatch.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 7 },
      data: { aiJobId: 'job-7', status: 'pending' },
    }));
    expect(result).toMatchObject({ batchId: 7, status: 'pending', feedbackCount: 2, jobId: 'job-7' });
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
});
