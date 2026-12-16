import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SharedModule } from '../shared/shared.module.js';

import { StudentFeedbackIntelligenceController } from './student-feedback-intelligence.controller.js';
import { StudentFeedbackIntelligenceService } from './student-feedback-intelligence.service.js';
import { StudentFeedbackIntelligenceAnalysisService } from './student-feedback-intelligence-analysis.service.js';

@Module({
  imports: [
    SharedModule,
    BullModule.registerQueue({ name: 'student-feedback-intelligence-analysis' }),
  ],
  controllers: [StudentFeedbackIntelligenceController],
  providers: [StudentFeedbackIntelligenceService, StudentFeedbackIntelligenceAnalysisService],
  exports: [StudentFeedbackIntelligenceService],
})
export class StudentFeedbackIntelligenceModule {}
