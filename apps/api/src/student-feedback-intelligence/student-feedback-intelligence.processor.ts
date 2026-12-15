import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { StudentFeedbackIntelligenceService } from './student-feedback-intelligence.service.js';
@Processor('student-feedback-intelligence-analysis', { concurrency: 2 })
export class StudentFeedbackIntelligenceProcessor extends WorkerHost {
  constructor(private readonly studentFeedbackIntelligence: StudentFeedbackIntelligenceService) { super(); }
  async process(job: Job<{ batchId: number }>): Promise<unknown> {
    if (job.name !== 'analyze-batch') return { ignored: true };
    return this.studentFeedbackIntelligence.runBatch(job.data.batchId);
  }
}
