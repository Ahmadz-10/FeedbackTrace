import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, UploadedFile, UseGuards, UseInterceptors, Req, Query } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express, Request } from 'express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { StaffGuard } from '../auth/staff.guard.js';
import { ImportBatchDto, ReviewFindingDto } from './task-a.dto.js';
import { TaskAService } from './task-a.service.js';
import { getCsvUploadError, TASK_A_CSV_MAX_BYTES } from './csv-upload.js';
import { TaskABatchQueryDto, TaskAFindingQueryDto } from './task-a.query.dto.js';

@Controller('api/v1/feedback-intelligence')
@UseGuards(JwtAuthGuard, StaffGuard)
export class TaskAController {
  constructor(private readonly taskA: TaskAService) {}
  @Get('health') health() { return { status: 'ok', module: 'student_feedback_intelligence', runtime: 'node' }; }
  @Get('overview') overview() { return this.taskA.getOverview(); }
  @Post('batches')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: TASK_A_CSV_MAX_BYTES },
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
    return this.taskA.importCsv(file.buffer, file.originalname, body, req.user.id);
  }
  @Get('batches') listBatches(@Query() query: TaskABatchQueryDto) { return this.taskA.listBatches(query); }
  @Get('batches/:id') getBatch(@Param('id', ParseIntPipe) id: number) { return this.taskA.getBatch(id); }
  @Post('batches/:id/analyze') analyze(@Param('id', ParseIntPipe) id: number) { return this.taskA.enqueueBatch(id); }
  @Delete('batches/:id') deleteBatch(@Param('id', ParseIntPipe) id: number) { return this.taskA.deleteBatch(id); }
  @Get('batches/:id/results') results(@Param('id', ParseIntPipe) id: number) { return this.taskA.getBatchResults(id); }
  @Get('batches/:id/summary') summary(@Param('id', ParseIntPipe) id: number) { return this.taskA.getBatchSummary(id); }
  @Get('findings/approved-for-form-generation') approvedFindingsForFormGeneration() { return this.taskA.listApprovedFindingsForFormGeneration(); }
  @Get('findings') findings(@Query() query: TaskAFindingQueryDto) { return this.taskA.listFindings(query); }
  @Get('findings/:code') finding(@Param('code') code: string) { return this.taskA.getFinding(code); }
  @Post('findings/:code/review')
  review(@Param('code') code: string, @Body() body: ReviewFindingDto, @Req() req: Request & { user: { id: number } }) {
    return this.taskA.reviewFinding(code, body, req.user.id);
  }
}
