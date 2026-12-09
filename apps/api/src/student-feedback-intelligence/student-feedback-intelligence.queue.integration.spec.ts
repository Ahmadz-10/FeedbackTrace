import { randomUUID } from 'node:crypto';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { describe, expect, it } from 'vitest';

const integrationTest = process.env.STUDENT_FEEDBACK_INTELLIGENCE_QUEUE_INTEGRATION === '1' ? it : it.skip;

describe('Student 2 BullMQ integration (Redis)', () => {
  integrationTest('processes a successful job and persists a failed job state in Redis', async () => {
    const queueName = 'student-feedback-intelligence-integration-' + randomUUID();
    const connection = {
      host: process.env.REDIS_HOST ?? '127.0.0.1',
      port: Number(process.env.REDIS_PORT ?? 6379),
      ...(process.env.REDIS_PASSWORD ? { password: process.env.REDIS_PASSWORD } : {}),
    };
    const queue = new Queue(queueName, { connection });
    const events = new QueueEvents(queueName, { connection });
    const worker = new Worker(queueName, async (job) => {
      if (job.data.shouldFail) throw new Error('intentional integration failure');
      return { batchId: job.data.batchId, handledBy: 'test-worker' };
    }, { connection, concurrency: 1 });

    try {
      await Promise.all([queue.waitUntilReady(), events.waitUntilReady(), worker.waitUntilReady()]);

      const successJob = await queue.add('analyze-batch', { batchId: 42 }, {
        removeOnComplete: false,
      });
      const successResult = await successJob.waitUntilFinished(events, 10000);
      expect(successResult).toEqual({ batchId: 42, handledBy: 'test-worker' });
      expect(await successJob.getState()).toBe('completed');

      const failedJob = await queue.add('analyze-batch', { shouldFail: true }, {
        attempts: 1,
        removeOnFail: false,
      });
      await expect(failedJob.waitUntilFinished(events, 10000)).rejects.toThrow(/intentional integration failure/);
      const failedJobFromRedis = await queue.getJob(String(failedJob.id));
      expect(failedJobFromRedis).toBeTruthy();
      expect(await failedJobFromRedis!.getState()).toBe('failed');
    } finally {
      await worker.close();
      await events.close();
      await queue.obliterate({ force: true });
      await queue.close();
    }
  });
});
