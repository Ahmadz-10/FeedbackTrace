import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, UploadedFile, UseGuards, UseInterceptors, Req, Query } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express, Request } from 'express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { StaffGuard } from '../auth/staff.guard.js';
import { ImportBatchDto, ReviewFindingDto, ReviewFindingRelationshipDto } from './student-feedback-intelligence.dto.js';
import { StudentFeedbackIntelligenceService } from './student-feedback-intelligence.service.js';
import { getCsvUploadError, STUDENT_FEEDBACK_INTELLIGENCE_CSV_MAX_BYTES } from './csv-upload.js';
import { StudentFeedbackIntelligenceBatchQueryDto, StudentFeedbackIntelligenceFindingQueryDto } from './student-feedback-intelligence.query.dto.js';

@Controller('api/v1/feedback-intelligence')
@UseGuards(JwtAuthGuard, StaffGuard)
export class StudentFeedbackIntelligenceController {
  constructor(private readonly studentFeedbackIntelligence: StudentFeedbackIntelligenceService) {}
  @Get('health') health() { return { status: 'ok', module: 'student_feedback_intelligence', runtime: 'node' }; }
  @Get('overview') overview() { return this.studentFeedbackIntelligence.getOverview(); }
  @Get('action-center') actionCenter() { return this.studentFeedbackIntelligence.getActionCenter(); }
  @Post('action-center/summarize') summarizeActionCenter() { return this.studentFeedbackIntelligence.generateActionCenterSummary(); }
  @Post('batches')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: STUDENT_FEEDBACK_INTELLIGENCE_CSV_MAX_BYTES },
    fileFilter: (_request, file, callback) => {
      const error = getCsvUploadError(file.originalname, file.mimetype);
      if (error) {
        callback(new BadRequestException(error), false);
        return;
      }
      callback(null, true);
    },
  }))
  async importBatch(@UploadedFile() file: Express.Multer.File | undefined, @Body() body: ImportBatchDto, @Req() req: Request & { user: { id: number } }) {
    if (!file) throw new BadRequestException('A CSV file is required.');
    return this.studentFeedbackIntelligence.importCsv(file.buffer, file.originalname, body, req.user.id);
  }
  @Get('batches') listBatches(@Query() query: StudentFeedbackIntelligenceBatchQueryDto) { return this.studentFeedbackIntelligence.listBatches(query); }
  @Get('batches/:id') getBatch(@Param('id', ParseIntPipe) id: number) { return this.studentFeedbackIntelligence.getBatch(id); }
  @Post('batches/:id/analyze') analyze(@Param('id', ParseIntPipe) id: number) { return this.studentFeedbackIntelligence.enqueueBatch(id); }
  @Delete('batches/:id') deleteBatch(@Param('id', ParseIntPipe) id: number) { return this.studentFeedbackIntelligence.deleteBatch(id); }
  @Get('batches/:id/results') results(@Param('id', ParseIntPipe) id: number) { return this.studentFeedbackIntelligence.getBatchResults(id); }
  @Get('batches/:id/summary') summary(@Param('id', ParseIntPipe) id: number) { return this.studentFeedbackIntelligence.getBatchSummary(id); }
  @Get('batches/:id/problem-identification') problemIdentification(@Param('id', ParseIntPipe) id: number) { return this.studentFeedbackIntelligence.getProblemIdentification(id); }
  @Get('batches/:id/follow-up-assessment') followUpAssessment(@Param('id', ParseIntPipe) id: number) { return this.studentFeedbackIntelligence.getFollowUpAssessment(id); }
  @Get('batches/:initialBatchId/integrated-assessment/:followUpBatchId') integratedAssessment(@Param('initialBatchId', ParseIntPipe) initialBatchId: number, @Param('followUpBatchId', ParseIntPipe) followUpBatchId: number) { return this.studentFeedbackIntelligence.getIntegratedAssessment(initialBatchId, followUpBatchId); }
  @Get('findings/approved-for-form-generation') approvedFindingsForFormGeneration() { return this.studentFeedbackIntelligence.listApprovedFindingsForFormGeneration(); }
  @Get('findings') findings(@Query() query: StudentFeedbackIntelligenceFindingQueryDto) { return this.studentFeedbackIntelligence.listFindings(query); }
  @Get('findings/:code') finding(@Param('code') code: string) { return this.studentFeedbackIntelligence.getFinding(code); }
  @Post('feedback-records/:id/relationship-review')
  reviewFollowUpRelationship(@Param('id', ParseIntPipe) id: number, @Body() body: ReviewFindingRelationshipDto, @Req() req: Request & { user: { id: number } }) {
    return this.studentFeedbackIntelligence.reviewFindingRelationship(id, body, req.user.id);
  }
  @Post('findings/:code/review')
  review(@Param('code') code: string, @Body() body: ReviewFindingDto, @Req() req: Request & { user: { id: number } }) {
    return this.studentFeedbackIntelligence.reviewFinding(code, body, req.user.id);
  }
}
