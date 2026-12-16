import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { parseFeedbackCsv } from './csv-import.js';
import { normalizeFeedbackText } from './preprocessing/normalize-feedback.js';
import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '@feedbacktrace/database';
import { PrismaService } from '../database/prisma.service.js';
import { StudentFeedbackIntelligenceAnalysisService, type AnalyzedMention, type FollowUpDiagnosticFindings, type FindingRelationshipAssessment } from './student-feedback-intelligence-analysis.service.js';
import type { ImportBatchDto, ReviewFindingDto } from './student-feedback-intelligence.dto.js';
import { ASPECT_BY_CODE, STUDENT_FEEDBACK_INTELLIGENCE_PIPELINE_VERSION, STUDENT_FEEDBACK_INTELLIGENCE_PROMPT_VERSION, STUDENT_FEEDBACK_INTELLIGENCE_SCHEMA_VERSION } from './student-feedback-intelligence.constants.js';
import { buildFindingSummary, buildFindingTitle, consolidateMentions } from './consolidation.js';
import { validateFeedbackReferences } from './reference-validator.js';
import { STUDENT_FEEDBACK_INTELLIGENCE_PROMPT_FINGERPRINT } from './prompts/extraction-v2.js';
import { withAnalysisRetry } from './retry-handler.js';
import { approvedFeedbackFindingSchema } from '@feedbacktrace/contracts';
import { buildProblemIdentification, type ProblemIdentificationFinding } from './problem-identification.js';
import { buildFollowUpAssessment, type FollowUpAssessmentFinding, type FollowUpAssessmentRecord } from './follow-up-assessment.js';
import { buildIntegratedAssessment } from './integrated-assessment.js';
import type { StudentFeedbackIntelligenceBatchQueryDto, StudentFeedbackIntelligenceFindingQueryDto } from './student-feedback-intelligence.query.dto.js';
import { GroqService } from '../shared/groq.service.js';
import { actionCenterAiSummarySchema, buildActionCenterItems, buildActionCenterNarrative, type ActionCenterFindingInput } from './action-center.js';

@Injectable()
export class StudentFeedbackIntelligenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analysis: StudentFeedbackIntelligenceAnalysisService,
    @InjectQueue('student-feedback-intelligence-analysis') private readonly queue: Queue,
    @Optional() private readonly groq?: GroqService,
  ) {}

  async importCsv(buffer: Buffer, filename: string, body: ImportBatchDto, userId: number) {
    let records: Array<ReturnType<typeof parseFeedbackCsv>[number] & { normalizedText: string }>;
    try {
      records = parseFeedbackCsv(buffer).map((record) => ({
        ...record,
        normalizedText: normalizeFeedbackText(record.commentText),
      }));
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'The uploaded CSV is invalid.');
    }

    const relatedFindingCodes = [...new Set(records
      .map((record) => record.relatedFindingCode)
      .filter((code): code is string => Boolean(code)))];
    if (relatedFindingCodes.length) {
      const approvedFindings = await this.prisma.consolidatedFinding.findMany({
        where: {
          findingCode: { in: relatedFindingCodes },
          reviewStatus: 'approved',
          feedbackLinks: {
            some: {
              feedbackRecord: {
                OR: [{ responseStage: 'initial' }, { formId: 'FORM-1' }],
              },
            },
          },
        },
        select: { findingCode: true },
      });
      const approvedCodes = new Set(approvedFindings.map((finding) => finding.findingCode));
      const unknownOrUnapproved = relatedFindingCodes.filter((code) => !approvedCodes.has(code));
      if (unknownOrUnapproved.length) {
        throw new BadRequestException(
          'Follow-up responses must reference existing staff-approved initial findings: ' + unknownOrUnapproved.join(', '),
        );
      }
    }

    const allowProposedAspects = body.allowProposedAspects === true || String(body.allowProposedAspects) === 'true';
    const maxAspectsPerFeedback = Math.min(10, Math.max(1, body.maxAspectsPerFeedback ?? 5));
    const initialJobId = 'student-feedback-intelligence-batch-' + randomUUID();
    const batch = await this.prisma.feedbackBatch.create({
      data: {
        batchCode: 'BATCH-' + randomUUID().slice(0, 12).toUpperCase(),
        aiJobId: initialJobId,
        title: body.title || filename.replace(/\.csv$/i, ''),
        source: body.source || 'csv_import',
        surveyPeriod: body.surveyPeriod ?? null,
        serviceDomain: body.serviceDomain ?? null,
        taxonomyVersion: body.taxonomyVersion || 'taxonomy-v1',
        createdBy: userId,
        status: 'queueing',
        stats: { totalFeedbacks: records.length, processedFeedbacks: 0, progressPercent: 0 },
        options: { allowProposedAspects, maxAspectsPerFeedback },
        records: {
          createMany: {
            data: records.map((record) => ({
              ...record,
              respondentGroups: record.respondentGroups as Prisma.InputJsonValue,
              groupEligibleCounts: record.groupEligibleCounts
                ? record.groupEligibleCounts as Prisma.InputJsonValue
                : Prisma.DbNull,
            })),
          },
        },
      },
      include: { _count: { select: { records: true } } },
    });

    const job = await this.queue.add('analyze-batch', { batchId: batch.id }, {
      jobId: initialJobId,
      attempts: 3,
      backoff: { type: 'exponential', delay: 15000 },
      removeOnComplete: 500,
      removeOnFail: 1000,
    }).catch(async () => {
      await this.prisma.feedbackBatch.update({
        where: { id: batch.id },
        data: {
          status: 'failed',
          errorMessage: 'Analysis could not be queued. Retry analysis from the batch page.',
          finishedAt: new Date(),
        },
      });
      return null;
    });

    if (!job) {
      return {
        batchId: batch.id, batchCode: batch.batchCode, status: 'failed',
        feedbackCount: batch._count.records,
        queueError: 'The CSV was imported, but the analysis job could not be queued. Retry it from the batch page.',
      };
    }

    await this.prisma.feedbackBatch.updateMany({
      where: { id: batch.id, status: 'queueing' },
      data: { status: 'pending' },
    });
    const latest = await this.prisma.feedbackBatch.findUnique({ where: { id: batch.id } });
    return { batchId: batch.id, batchCode: batch.batchCode, status: latest?.status ?? 'pending', feedbackCount: batch._count.records, jobId: String(job.id) };
  }

  async enqueueBatch(batchId: number) {
    const batch = await this.prisma.feedbackBatch.findUnique({ where: { id: batchId } });
    if (!batch) throw new NotFoundException('Batch not found.');
    if (await this.prisma.findingReview.count({ where: { finding: { batchId } } })) {
      throw new ConflictException('A batch with reviewed findings cannot be re-analysed.');
    }

    if (batch.status === 'queueing') {
      const existingQueueingJob = batch.aiJobId ? await this.queue.getJob(batch.aiJobId) : null;
      if (existingQueueingJob) {
        const state = await existingQueueingJob.getState();
        if (['waiting', 'active', 'delayed', 'waiting-children', 'prioritized'].includes(state)) {
          return { batchId, jobId: String(existingQueueingJob.id), status: 'queueing', alreadyQueued: true };
        }
      }
      const queueClaimAgeMs = Date.now() - new Date(batch.updatedAt).getTime();
      if (queueClaimAgeMs < 60_000) {
        return { batchId, jobId: batch.aiJobId, status: 'queueing', alreadyQueued: true };
      }
      // A stale claim is safe to replace: the intended job ID is stored before Queue.add.
    }
    if (batch.status === 'pending' || batch.status === 'processing') {
      const existingJob = batch.aiJobId ? await this.queue.getJob(batch.aiJobId) : null;
      if (existingJob) {
        const state = await existingJob.getState();
        if (['waiting', 'active', 'delayed', 'waiting-children', 'prioritized'].includes(state)) {
          return { batchId, jobId: String(existingJob.id), status: batch.status, alreadyQueued: true };
        }
      }
    }

    // Move into a distinct queueing state before contacting Redis. Only one
    // concurrent staff request can win this compare-and-set transition.
    const claimed = await this.prisma.feedbackBatch.updateMany({
      where: { id: batchId, updatedAt: batch.updatedAt, status: batch.status },
      data: { status: 'queueing', errorMessage: null },
    });
    if (!claimed.count) {
      const latest = await this.prisma.feedbackBatch.findUnique({ where: { id: batchId } });
      if (latest && ['queueing', 'pending', 'processing'].includes(latest.status)) {
        return { batchId, jobId: latest.aiJobId, status: latest.status, alreadyQueued: true };
      }
      throw new ConflictException('The batch changed while a retry was being queued. Refresh and try again.');
    }

    const retryJobId = 'student-feedback-intelligence-batch-' + batchId + '-' + randomUUID();
    const jobIdSaved = await this.prisma.feedbackBatch.updateMany({
      where: { id: batchId, status: 'queueing' },
      data: { aiJobId: retryJobId },
    });
    if (!jobIdSaved.count) {
      const latest = await this.prisma.feedbackBatch.findUnique({ where: { id: batchId } });
      if (latest && ['queueing', 'pending', 'processing'].includes(latest.status)) {
        return { batchId, jobId: latest.aiJobId, status: latest.status, alreadyQueued: true };
      }
      throw new ConflictException('The batch changed before the retry job ID could be saved.');
    }

    let job: Awaited<ReturnType<Queue['add']>>;
    try {
      job = await this.queue.add('analyze-batch', { batchId }, {
        jobId: retryJobId,
        attempts: 3,
        backoff: { type: 'exponential', delay: 15000 },
        removeOnComplete: 500,
        removeOnFail: 1000,
      });
    } catch (error) {
      await this.prisma.feedbackBatch.updateMany({
        where: { id: batchId, status: 'queueing' },
        data: {
          status: 'failed',
          errorMessage: 'Analysis could not be queued. Check Redis and retry from the batch page.',
          finishedAt: new Date(),
        },
      });
      throw new ServiceUnavailableException('Analysis could not be queued. Check Redis and retry.');
    }

    await this.prisma.feedbackBatch.updateMany({
      where: { id: batchId, status: 'queueing' },
      data: { status: 'pending', errorMessage: null },
    });
    const latest = await this.prisma.feedbackBatch.findUnique({ where: { id: batchId } });
    return { batchId, jobId: String(job.id), status: latest?.status ?? 'pending' };
  }

  async listBatches(query: StudentFeedbackIntelligenceBatchQueryDto = new (class {
    page = 1; pageSize = 20; search?: string; status?: string;
  })()) {
    const page = Math.max(1, query.page || 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize || 20));
    const where: Prisma.FeedbackBatchWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? {
        OR: [
          { batchCode: { contains: query.search, mode: 'insensitive' } },
          { title: { contains: query.search, mode: 'insensitive' } },
          { source: { contains: query.search, mode: 'insensitive' } },
        ],
      } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.feedbackBatch.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { _count: { select: { records: true, findings: true } } },
      }),
      this.prisma.feedbackBatch.count({ where }),
    ]);
    return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }

  async getBatch(id: number) {
    const batch = await this.prisma.feedbackBatch.findUnique({
      where: { id },
      include: { _count: { select: { records: true, findings: true } } },
    });
    if (!batch) throw new NotFoundException('Batch not found.');
    return batch;
  }

  async deleteBatch(id: number) {
    const batch = await this.prisma.feedbackBatch.findUnique({
      where: { id },
      include: { _count: { select: { records: true, findings: true } } },
    });
    if (!batch) throw new NotFoundException('Batch not found.');

    if (['queueing', 'pending', 'processing'].includes(batch.status)) {
      throw new ConflictException('An active or queued batch cannot be deleted. Wait for analysis to finish first.');
    }

    if (batch.aiJobId) {
      const job = await this.queue.getJob(batch.aiJobId);
      if (job) {
        const state = await job.getState();
        if (['waiting', 'active', 'delayed', 'waiting-children', 'prioritized', 'paused'].includes(state)) {
          throw new ConflictException('The batch still has a queued or running analysis job. Wait for it to finish before deleting.');
        }
        try {
          await job.remove();
        } catch {
          throw new ServiceUnavailableException('The batch job could not be removed from Redis. Try again.');
        }
      }
    }

    await this.prisma.feedbackBatch.delete({ where: { id } });
    return {
      batchId: id,
      batchCode: batch.batchCode,
      deleted: true,
      deletedRecords: batch._count.records,
      deletedFindings: batch._count.findings,
    };
  }

  async getBatchResults(id: number) {
    const batch = await this.prisma.feedbackBatch.findUnique({
      where: { id },
      include: {
        records: {
          orderBy: { id: 'asc' },
          include: {
            analysis: {
              include: {
                aspectMentions: { include: { evidence: true } },
                relationshipReviews: {
                  orderBy: { createdAt: 'desc' },
                  include: { reviewer: { select: { id: true, name: true } } },
                },
              },
            },
          },
        },
        findings: true,
      },
    });
    if (!batch) throw new NotFoundException('Batch not found.');
    return batch;
  }

  async getBatchSummary(id: number) {
    const batch = await this.prisma.feedbackBatch.findUnique({
      where: { id },
      include: { _count: { select: { records: true, findings: true } } },
    });
    if (!batch) throw new NotFoundException('Batch not found.');

    const [analysed, skipped, failed, mentions] = await Promise.all([
      this.prisma.feedbackAnalysis.count({ where: { record: { batchId: id }, status: 'analyzed' } }),
      this.prisma.feedbackAnalysis.count({ where: { record: { batchId: id }, status: 'skipped' } }),
      this.prisma.feedbackAnalysis.count({ where: { record: { batchId: id }, status: 'failed' } }),
      this.prisma.feedbackAspectMention.groupBy({
        by: ['aspectCode', 'sentiment'],
        where: { record: { batchId: id } },
        _count: { _all: true },
      }),
    ]);

    return {
      batchId: id,
      batchCode: batch.batchCode,
      status: batch.status,
      stats: { totalFeedbacks: batch._count.records, analysed, skipped, failed, totalFindings: batch._count.findings },
      progress: batch.stats,
      errorMessage: batch.errorMessage,
      mentions,
    };
  }

  async listFindings(query: StudentFeedbackIntelligenceFindingQueryDto = new (class {
    page = 1; pageSize = 20; search?: string; reviewStatus?: string; aspectCode?: string;
  })()) {
    const page = Math.max(1, query.page || 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize || 20));
    const where: Prisma.ConsolidatedFindingWhereInput = {
      ...(query.reviewStatus ? { reviewStatus: query.reviewStatus } : {}),
      ...(query.aspectCode ? { aspectCode: query.aspectCode } : {}),
      ...(query.search ? {
        OR: [
          { findingCode: { contains: query.search, mode: 'insensitive' } },
          { issueTitle: { contains: query.search, mode: 'insensitive' } },
          { issueSummary: { contains: query.search, mode: 'insensitive' } },
          { aspectCode: { contains: query.search, mode: 'insensitive' } },
        ],
      } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.consolidatedFinding.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { batch: { select: { id: true, batchCode: true, title: true } } },
      }),
      this.prisma.consolidatedFinding.count({ where }),
    ]);
    return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }


  async getActionCenter() {
    const [totalBatches, totalFeedback, analyzedFeedback, skippedFeedback, failedFeedback, totalFindingCount, pendingReview, minorityFindingCount, nonPendingMinorityCount, nonMinorityFollowUpCount, activeBatches, rawFindings, topAspectRows, sentimentRows] = await Promise.all([
      this.prisma.feedbackBatch.count(),
      this.prisma.feedbackRecord.count(),
      this.prisma.feedbackAnalysis.count({ where: { status: 'analyzed' } }),
      this.prisma.feedbackAnalysis.count({ where: { status: 'skipped' } }),
      this.prisma.feedbackAnalysis.count({ where: { status: 'failed' } }),
      this.prisma.consolidatedFinding.count(),
      this.prisma.consolidatedFinding.count({ where: { reviewStatus: 'pending_review' } }),
      this.prisma.consolidatedFinding.count({
        where: {
          reviewStatus: { not: 'rejected' },
          OR: [{ singleFeedbackSupport: true }, { uniqueFeedbackCount: { lte: 2 } }],
        },
      }),
      this.prisma.consolidatedFinding.count({
        where: {
          reviewStatus: { notIn: ['pending_review', 'rejected'] },
          OR: [{ singleFeedbackSupport: true }, { uniqueFeedbackCount: { lte: 2 } }],
        },
      }),
      this.prisma.consolidatedFinding.count({
        where: {
          reviewStatus: { notIn: ['pending_review', 'rejected'] },
          findingType: { in: ['service_weakness', 'mixed'] },
          singleFeedbackSupport: false,
          uniqueFeedbackCount: { gt: 2 },
        },
      }),
      this.prisma.feedbackBatch.count({ where: { status: { in: ['queueing', 'pending', 'processing'] } } }),
      this.prisma.consolidatedFinding.findMany({
        where: { reviewStatus: { not: 'rejected' } },
        orderBy: [{ reviewStatus: 'asc' }, { uniqueFeedbackCount: 'desc' }, { createdAt: 'desc' }],
        take: 500,
        include: {
          batch: { select: { batchCode: true, title: true } },
          feedbackLinks: {
            take: 100,
            include: {
              feedbackRecord: {
                select: {
                  feedbackId: true,
                  analysis: {
                    select: {
                      aspectMentions: {
                        select: {
                          aspectCode: true,
                          evidence: { select: { quote: true, status: true } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.feedbackAspectMention.groupBy({
        by: ['aspectCode'],
        _count: { _all: true },
        orderBy: { _count: { aspectCode: 'desc' } },
        take: 6,
      }),

      this.prisma.feedbackAspectMention.groupBy({
        by: ['sentiment'],
        _count: { _all: true },
      }),
    ]);

    const allItems = buildActionCenterItems(rawFindings as unknown as ActionCenterFindingInput[]);
    const actionItems = allItems
      .filter((item) => item.decision !== 'monitor')
      .sort((a, b) => {
        const rank = { staff_review: 0, minority_review: 1, follow_up: 2, monitor: 3 };
        return rank[a.decision] - rank[b.decision] || b.uniqueFeedbackCount - a.uniqueFeedbackCount;
      });
    const themes = topAspectRows.map((row) => ({ aspectCode: row.aspectCode, count: row._count._all }));
    const actionCandidateCount = pendingReview + nonPendingMinorityCount + nonMinorityFollowUpCount;
    const statistics = {
      totalBatches, totalFeedback, analyzedFeedback, skippedFeedback, failedFeedback,
      totalFindings: totalFindingCount, pendingReview,
      actionCandidates: actionCandidateCount,
      minorityFindings: minorityFindingCount,
      activeBatches,
    };
    return {
      generatedAt: new Date().toISOString(),
      statistics,
      topThemes: themes,
      sentimentDistribution: sentimentRows.map((row) => ({ sentiment: row.sentiment, count: row._count._all })),
      summary: buildActionCenterNarrative({
        totalBatches, totalFeedback, totalFindings: totalFindingCount,
        actionCandidates: actionCandidateCount,
        minorityFindings: statistics.minorityFindings,
        themes,
      }),
      items: actionItems.slice(0, 24),
    };
  }

  async generateActionCenterSummary() {
    const data = await this.getActionCenter();
    if (!data.statistics.totalFeedback) {
      throw new BadRequestException('Import and analyze feedback before generating an AI summary.');
    }
    const allowedCodes = new Set(data.items.map((item) => item.findingCode));
    const prompt = [
      'You are a university Quality Assurance analyst supporting staff decisions.',
      'Synthesize the supplied aggregate feedback findings. Use only the supplied facts and validated evidence excerpts.',
      'Do not invent root causes, incidents, responsible units, prevalence, or outcomes.',
      'Frequency is not impact. Preserve low-frequency and minority findings; do not omit them because they have few reports.',
      'Distinguish staff review, follow-up survey, operational review, and monitoring.',
      'Recommendations are advisory. Do not claim that an issue is proven or resolved.',
      'Return JSON with overallSummary, keyThemes[{label,observation,findingCodes}], recommendedActions[{findingCode,priority,rationale,steps,actionType}], caveats.',
      'Only reference finding codes present in the supplied findings.',
    ].join('\\n');
    const input = {
      statistics: data.statistics,
      topThemes: data.topThemes,
      findings: data.items.map((item) => ({
        findingCode: item.findingCode,
        issueTitle: item.issueTitle,
        issueSummary: item.issueSummary,
        aspectCode: item.aspectCode,
        findingType: item.findingType,
        reviewStatus: item.reviewStatus,
        uniqueFeedbackCount: item.uniqueFeedbackCount,
        minorityFinding: item.minorityFinding,
        rationale: item.rationale,
        evidenceQuotes: item.evidenceQuotes,
        suggestedActions: item.suggestedActions,
      })),
    };
    if (!this.groq) throw new ServiceUnavailableException('AI summary service is unavailable.');
    const response = await this.groq.completeJson(prompt, JSON.stringify(input));
    let parsed: unknown;
    try { parsed = JSON.parse(response.content); }
    catch { throw new ServiceUnavailableException('AI summary returned invalid JSON. Try again.'); }
    const validated = actionCenterAiSummarySchema.safeParse(parsed);
    if (!validated.success) {
      throw new ServiceUnavailableException('AI summary did not match the required schema. Try again.');
    }
    return {
      ...validated.data,
      keyThemes: validated.data.keyThemes.map((theme) => ({
        ...theme,
        findingCodes: theme.findingCodes.filter((code) => allowedCodes.has(code)),
      })),
      recommendedActions: validated.data.recommendedActions.filter((action) => allowedCodes.has(action.findingCode)),
      modelId: response.modelId,
      promptVersion: 'action-center-v1',
      generatedAt: new Date().toISOString(),
    };
  }

  async getOverview() {
    const [batches, feedbackRecords, findings, pendingReview, activeBatches] = await Promise.all([
      this.prisma.feedbackBatch.count(),
      this.prisma.feedbackRecord.count(),
      this.prisma.consolidatedFinding.count(),
      this.prisma.consolidatedFinding.count({ where: { reviewStatus: 'pending_review' } }),
      this.prisma.feedbackBatch.count({ where: { status: { in: ['queueing', 'pending', 'processing'] } } }),
    ]);
    return { batches, feedbackRecords, findings, pendingReview, activeBatches };
  }

  async listApprovedFindingsForFormGeneration() {
    const rows = await this.prisma.consolidatedFinding.findMany({
      where: { reviewStatus: 'approved' },
      orderBy: { reviewedAt: 'desc' },
      take: 500,
      select: {
        findingCode: true,
        reviewStatus: true,
        aspectCode: true,
        issueTitle: true,
        issueSummary: true,
        uniqueFeedbackCount: true,
        sentimentDistribution: true,
      },
    });
    const findings = rows.map((row) => approvedFeedbackFindingSchema.parse({
      findingId: row.findingCode,
      reviewStatus: row.reviewStatus,
      aspectCode: row.aspectCode,
      issueTitle: row.issueTitle,
      issueSummary: row.issueSummary,
      uniqueFeedbackCount: row.uniqueFeedbackCount,
      sentimentDistribution: row.sentimentDistribution,
    }));
    return { contract: 'approvedFeedbackFindingSchema@1.0', count: findings.length, findings };
  }

  async getProblemIdentification(batchId: number) {
    const batch = await this.prisma.feedbackBatch.findUnique({
      where: { id: batchId },
      select: { id: true, batchCode: true, title: true, surveyPeriod: true, serviceDomain: true, taxonomyVersion: true },
    });
    if (!batch) throw new NotFoundException('Batch not found.');

    const rows = await this.prisma.consolidatedFinding.findMany({
      where: { batchId, reviewStatus: 'approved' },
      orderBy: { reviewedAt: 'desc' },
      select: {
        findingCode: true,
        reviewStatus: true,
        aspectCode: true,
        findingType: true,
        issueTitle: true,
        issueSummary: true,
        uniqueFeedbackCount: true,
        sentimentDistribution: true,
        minorityViews: true,
        reasonCategory: true,
        feedbackLinks: {
          select: {
            feedbackRecord: {
              select: {
                feedbackId: true,
                responseStage: true,
                formId: true,
                respondentGroup: true,
                respondentGroups: true,
                ratingScore: true,
                ratingScaleMin: true,
                ratingScaleMax: true,
                analysis: {
                  select: {
                    aspectMentions: {
                      select: {
                        aspectCode: true,
                        evidence: { select: { id: true, status: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const items = buildProblemIdentification(rows as unknown as ProblemIdentificationFinding[]);
    return {
      batch,
      totalApprovedFindings: items.length,
      followUpCriteriaCount: items.filter((item) => item.targetCriteria !== null).length,
      items,
      note: 'Target groups are investigation suggestions based on linked initial responses. Student 1 remains responsible for deterministic eligibility, consent, and distribution.',
    };
  }

  async getFollowUpAssessment(batchId: number) {
    const batch = await this.prisma.feedbackBatch.findUnique({
      where: { id: batchId },
      select: { id: true, batchCode: true, title: true, surveyPeriod: true, serviceDomain: true },
    });
    if (!batch) throw new NotFoundException('Batch not found.');

    const records = await this.prisma.feedbackRecord.findMany({
      where: {
        batchId,
        OR: [
          { responseStage: 'follow_up' },
          { formId: { in: ['FORM-2A', 'FORM-2B', 'FORM-2C'] } },
        ],
      },
      orderBy: { id: 'asc' },
      select: {
        feedbackId: true,
        responseStage: true,
        formId: true,
        respondentGroup: true,
        respondentGroups: true,
        respondentId: true,
        groupEligibleCounts: true,
        questionText: true,
        diagnosticDimension: true,
        relatedFindingCode: true,
        analysis: {
          select: {
            diagnosticFindings: true,
            findingRelationship: true,
            aspectMentions: {
              select: {
                aspectCode: true,
                sentiment: true,
                reasonCategory: true,
                evidence: { select: { id: true, status: true } },
              },
            },
          },
        },
      },
    });
    const codes = [...new Set(records
      .map((record) => record.relatedFindingCode)
      .filter((code): code is string => Boolean(code)))];
    const initialFindings = codes.length
      ? await this.prisma.consolidatedFinding.findMany({
          where: { findingCode: { in: codes }, reviewStatus: 'approved' },
          select: {
            findingCode: true,
            reviewStatus: true,
            issueTitle: true,
            issueSummary: true,
            aspectCode: true,
            findingType: true,
            sentimentDistribution: true,
            uniqueFeedbackCount: true,
          },
        })
      : [];
    return {
      batch,
      ...buildFollowUpAssessment(
        records as unknown as FollowUpAssessmentRecord[],
        initialFindings as unknown as FollowUpAssessmentFinding[],
      ),
    };
  }

  async getIntegratedAssessment(initialBatchId: number, followUpBatchId: number) {
    const [initial, followUp] = await Promise.all([
      this.getProblemIdentification(initialBatchId),
      this.getFollowUpAssessment(followUpBatchId),
    ]);
    return buildIntegratedAssessment(
      initial as Parameters<typeof buildIntegratedAssessment>[0],
      followUp as Parameters<typeof buildIntegratedAssessment>[1],
    );
  }

  async getFinding(code: string) {
    const finding = await this.prisma.consolidatedFinding.findUnique({
      where: { findingCode: code },
      include: {
        batch: true,
        reviews: { orderBy: { createdAt: 'desc' }, include: { reviewer: { select: { id: true, name: true } } } },
        feedbackLinks: {
          include: {
            feedbackRecord: {
              include: { analysis: { include: { aspectMentions: { include: { evidence: true } } } } },
            },
          },
        },
      },
    });
    if (!finding) throw new NotFoundException('Finding not found.');
    return finding;
  }

  async reviewFindingRelationship(feedbackRecordId: number, input: import('./student-feedback-intelligence.dto.js').ReviewFindingRelationshipDto, reviewerId: number) {
    return this.prisma.$transaction(async (tx) => {
      const analysis = await tx.feedbackAnalysis.findUnique({
        where: { feedbackRecordId },
        select: { id: true, findingRelationship: true },
      });
      if (!analysis || !analysis.findingRelationship || typeof analysis.findingRelationship !== 'object' || Array.isArray(analysis.findingRelationship)) {
        throw new NotFoundException('Follow-up finding relationship not found.');
      }
      const current = analysis.findingRelationship as Record<string, unknown>;
      const previousType = typeof current.type === 'string' ? current.type : 'not_confirmed';
      if (current.reviewStatus === 'accepted' || current.reviewStatus === 'reclassified' || current.reviewStatus === 'rejected') {
        throw new ConflictException('This finding relationship has already received a final staff review.');
      }
      const newType = input.action === 'reclassify'
        ? input.relationshipType!
        : input.action === 'reject' ? 'not_confirmed' : previousType;
      const reviewStatus = input.action === 'accept' ? 'accepted' : input.action === 'reclassify' ? 'reclassified' : 'rejected';
      const reviewedAt = new Date().toISOString();
      const reviewedRelationship = {
        ...current,
        type: newType,
        reviewStatus,
        reviewRequired: false,
        reviewedAt,
        reviewNote: input.note ?? null,
      };
      const updated = await tx.feedbackAnalysis.update({
        where: { id: analysis.id },
        data: { findingRelationship: reviewedRelationship as Prisma.InputJsonValue },
      });
      const review = await tx.findingRelationshipReview.create({
        data: {
          feedbackAnalysisId: analysis.id,
          reviewerId,
          action: input.action,
          previousType,
          newType,
          note: input.note,
        },
      });
      return { relationship: updated.findingRelationship, review };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async reviewFinding(code: string, input: ReviewFindingDto, reviewerId: number) {
    const finding = await this.prisma.consolidatedFinding.findUnique({ where: { findingCode: code } });
    if (!finding) throw new NotFoundException('Finding not found.');
    if (finding.reviewStatus !== 'pending_review') throw new ConflictException('This finding has already received a final review decision.');
    if (input.action === 'edit' && !input.issueTitle && !input.issueSummary) throw new BadRequestException('Edit requires a changed title or summary.');
    if (input.action !== 'edit' && (input.issueTitle || input.issueSummary)) throw new BadRequestException('Only edit actions may change the finding title or summary.');

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.consolidatedFinding.findUnique({ where: { id: finding.id } });
      if (!current || current.reviewStatus !== 'pending_review') throw new ConflictException('Finding is no longer pending review.');

      const changes: Record<string, { old: string; new: string }> = {};
      if (input.action === 'edit') {
        if (input.issueTitle && input.issueTitle !== current.issueTitle) changes.issueTitle = { old: current.issueTitle, new: input.issueTitle };
        if (input.issueSummary && input.issueSummary !== current.issueSummary) changes.issueSummary = { old: current.issueSummary, new: input.issueSummary };
        if (!Object.keys(changes).length) throw new BadRequestException('The edit did not change any field.');
      }

      const newStatus = input.action === 'approve' ? 'approved' : input.action === 'reject' ? 'rejected' : 'pending_review';
      const updated = await tx.consolidatedFinding.update({
        where: { id: current.id },
        data: {
          ...(changes.issueTitle ? { issueTitle: changes.issueTitle.new } : {}),
          ...(changes.issueSummary ? { issueSummary: changes.issueSummary.new } : {}),
          reviewStatus: newStatus,
          reviewedAt: input.action === 'edit' ? null : new Date(),
        },
      });
      const review = await tx.findingReview.create({
        data: {
          findingId: current.id,
          reviewerId,
          action: input.action,
          previousStatus: current.reviewStatus,
          newStatus,
          changes: Object.keys(changes).length ? changes as Prisma.InputJsonValue : Prisma.JsonNull,
          note: input.note,
        },
      });
      return { finding: updated, review };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async runBatch(batchId: number) {
    const batch = await this.prisma.feedbackBatch.findUnique({
      where: { id: batchId },
      include: { records: { orderBy: { id: 'asc' } } },
    });
    if (!batch) throw new NotFoundException('Batch not found.');
    if (!batch.records.length) throw new BadRequestException('Batch contains no feedback.');
    if (batch.status === 'completed') {
      return { batchId, status: 'completed', alreadyCompleted: true, totalFeedbacks: batch.records.length };
    }
    if (batch.status === 'processing') {
      return { batchId, status: 'processing', alreadyRunning: true, totalFeedbacks: batch.records.length };
    }
    if (await this.prisma.findingReview.count({ where: { finding: { batchId } } })) {
      throw new ConflictException('A batch with reviewed findings cannot be re-analysed.');
    }

    const claimed = await this.prisma.feedbackBatch.updateMany({
      where: { id: batchId, status: { in: ['queueing', 'pending', 'failed', 'partially_completed'] } },
      data: {
        status: 'processing',
        startedAt: new Date(),
        finishedAt: null,
        errorMessage: null,
        stats: {
          totalFeedbacks: batch.records.length,
          processedFeedbacks: 0,
          analyzedFeedbacks: 0,
          skippedFeedbacks: 0,
          failedFeedbacks: 0,
          progressPercent: 0,
        } as Prisma.InputJsonValue,
      },
    });
    if (!claimed.count) {
      const latest = await this.prisma.feedbackBatch.findUnique({ where: { id: batchId } });
      if (latest?.status === 'completed') {
        return { batchId, status: 'completed', alreadyCompleted: true, totalFeedbacks: batch.records.length };
      }
      if (latest?.status === 'processing') {
        return { batchId, status: 'processing', alreadyRunning: true, totalFeedbacks: batch.records.length };
      }
      throw new ConflictException('Batch status changed before the worker could claim it.');
    }

    try {
    const options = (batch.options ?? {}) as { allowProposedAspects?: boolean; maxAspectsPerFeedback?: number };
    const linkedFindingCodes = [...new Set(batch.records
      .map((record) => record.relatedFindingCode)
      .filter((code): code is string => Boolean(code)))];
    const linkedInitialFindings = linkedFindingCodes.length
      ? await this.prisma.consolidatedFinding.findMany({
          where: { findingCode: { in: linkedFindingCodes }, reviewStatus: 'approved' },
          select: { findingCode: true, aspectCode: true, issueTitle: true, issueSummary: true },
        })
      : [];
    const linkedFindingByCode = new Map(linkedInitialFindings.map((finding) => [finding.findingCode, finding]));
    const results: Array<{
      recordId: number; feedbackId: string; commentText: string; status: string;
      mentions: AnalyzedMention[]; qualityFlags: string[]; error?: string; modelId?: string;
      diagnosticFindings?: FollowUpDiagnosticFindings;
      findingRelationship?: FindingRelationshipAssessment;
    }> = [];

    const persistProgress = async () => {
      const analyzedFeedbacks = results.filter((item) => item.status === 'analyzed').length;
      const skippedFeedbacks = results.filter((item) => item.status === 'skipped').length;
      const failedFeedbacks = results.filter((item) => item.status === 'failed').length;
      await this.prisma.feedbackBatch.update({
        where: { id: batchId },
        data: {
          stats: {
            totalFeedbacks: batch.records.length,
            processedFeedbacks: results.length,
            analyzedFeedbacks,
            skippedFeedbacks,
            failedFeedbacks,
            progressPercent: Math.round((results.length / batch.records.length) * 100),
          } as Prisma.InputJsonValue,
        },
      });
    };

    for (const record of batch.records) {
      if (!record.commentText.trim()) {
        results.push({ recordId: record.id, feedbackId: record.feedbackId, commentText: record.commentText, status: 'skipped', mentions: [], qualityFlags: ['empty_comment'] });
        await persistProgress();
        continue;
      }
      try {
        let analysisAttempts = 0;
        const analyzed = await withAnalysisRetry(
          async (attempt) => {
            analysisAttempts += 1;
            const initialFinding = record.relatedFindingCode
              ? linkedFindingByCode.get(record.relatedFindingCode)
              : undefined;
            const analyzed = await this.analysis.analyzeComment(record.commentText, {
              allowProposedAspects: options.allowProposedAspects ?? false,
              maxAspects: options.maxAspectsPerFeedback ?? 5,
              languageHint: record.languageHint ?? undefined,
              questionText: record.responseStage === 'follow_up' ? record.questionText ?? undefined : undefined,
              diagnosticDimension: record.responseStage === 'follow_up' ? record.diagnosticDimension ?? undefined : undefined,
              ...(initialFinding ? { initialFinding } : {}),
            });
            const evidenceFailed = analyzed.qualityFlags.includes('invalid_evidence')
              || analyzed.qualityFlags.includes('missing_evidence');
            if (evidenceFailed && attempt < 2) {
              throw new Error('LLM evidence did not pass source validation; retrying this feedback record.');
            }
            return analyzed;
          },
          {
            attempts: 2,
            delayMs: 100,
            shouldRetry: (error) => error instanceof Error
              && !error.message.includes('GROQ_API_KEY is not configured'),
          },
        );
        if (analysisAttempts > 1) analyzed.qualityFlags.push('analysis_retried');
        results.push({
          recordId: record.id, feedbackId: record.feedbackId, commentText: record.commentText,
          status: 'analyzed', mentions: analyzed.mentions, qualityFlags: analyzed.qualityFlags, modelId: analyzed.modelId,
          diagnosticFindings: analyzed.diagnosticFindings,
          findingRelationship: analyzed.findingRelationship,
        });
        await persistProgress();
      } catch (error) {
        results.push({
          recordId: record.id, feedbackId: record.feedbackId, commentText: record.commentText,
          status: 'failed', mentions: [], qualityFlags: ['analysis_failed'],
          error: error instanceof Error ? error.message : 'Unknown analysis error',
        });
        await persistProgress();
      }
    }

    // A mention without at least one verified quote cannot support a finding.
    const eligibleMentions = results.flatMap((result) =>
      result.mentions
        .filter((mention) => mention.evidence.some((evidence) => evidence.status === 'valid'))
        .map((mention) => ({ recordId: result.recordId, feedbackId: result.feedbackId, mention })),
    );
    const references = validateFeedbackReferences(
      batch.records.map((record) => ({ recordId: record.id, feedbackId: record.feedbackId })),
      eligibleMentions.map(({ recordId, feedbackId }) => ({ recordId, feedbackId })),
    );
    if (references.some((reference) => !reference.valid)) {
      throw new Error('Finding consolidation contains a feedback reference outside its source batch.');
    }
    const consolidatedGroups = consolidateMentions(eligibleMentions);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.feedbackAnalysis.deleteMany({ where: { record: { batchId } } });
        await tx.consolidatedFinding.deleteMany({ where: { batchId } });

        for (const result of results) {
          await tx.feedbackRecord.update({
            where: { id: result.recordId },
            data: { qualityFlags: result.qualityFlags as Prisma.InputJsonValue },
          });
          await tx.feedbackAnalysis.create({
            data: {
              feedbackRecordId: result.recordId,
              status: result.status,
              provider: result.modelId ? 'groq' : null,
              modelId: result.modelId,
              promptVersion: STUDENT_FEEDBACK_INTELLIGENCE_PROMPT_VERSION,
              pipelineVersion: STUDENT_FEEDBACK_INTELLIGENCE_PIPELINE_VERSION,
              schemaVersion: STUDENT_FEEDBACK_INTELLIGENCE_SCHEMA_VERSION,
              qualityFlags: result.qualityFlags as Prisma.InputJsonValue,
              diagnosticFindings: result.diagnosticFindings
                ? result.diagnosticFindings as unknown as Prisma.InputJsonValue
                : Prisma.DbNull,
              findingRelationship: result.findingRelationship
                ? result.findingRelationship as unknown as Prisma.InputJsonValue
                : Prisma.DbNull,
              errorMessage: result.error,
              aspectMentions: {
                create: result.mentions.map((mention) => ({
                  feedbackRecordId: result.recordId,
                  mentionCode: randomUUID(),
                  aspectCode: mention.aspectCode,
                  isProposedAspect: mention.isProposedAspect,
                  proposedAspectLabel: mention.proposedAspectLabel,
                  sentiment: mention.sentiment,
                  sentimentStrength: mention.sentimentStrength,
                  reasonType: mention.reasonType,
                  reasonCategory: mention.reasonCategory,
                  reasonDescription: mention.reasonDescription,
                  evidence: {
                    create: mention.evidence.map((evidence) => ({
                      feedbackRecordId: result.recordId,
                      quote: evidence.quote,
                      startChar: evidence.startChar,
                      endChar: evidence.endChar,
                      status: evidence.status,
                    })),
                  },
                })),
              },
            },
          });
        }

        for (const group of consolidatedGroups) {
          const aspect = ASPECT_BY_CODE.get(group.aspectCode);
          const first = group.items[0];
          const finding = await tx.consolidatedFinding.create({
            data: {
              batchId,
              findingCode: 'FND-' + createHash('sha256').update(JSON.stringify([batchId, group.aspectCode, group.proposedAspectLabel, group.reasonType, group.reasonCategory])).digest('hex').slice(0, 12).toUpperCase(),
              aspectCode: group.aspectCode,
              proposedAspectLabel: group.proposedAspectLabel,
              reasonCategory: group.reasonCategory,
              reasonType: group.reasonType,
              findingType: group.findingType,
              issueTitle: buildFindingTitle(group, aspect?.name),
              issueSummary: buildFindingSummary(group),
              uniqueFeedbackCount: group.feedbackIds.length,
              mentionCount: group.items.length,
              sentimentDistribution: group.sentimentDistribution,
              minorityViews: group.minorityViews as Prisma.InputJsonValue,
              singleFeedbackSupport: group.feedbackIds.length === 1,
            },
          });
          await tx.findingFeedback.createMany({
            data: [...new Set(group.items.map((item) => item.recordId))].map((feedbackRecordId) => ({ findingId: finding.id, feedbackRecordId })),
          });
        }

        const analyzedCount = results.filter((item) => item.status === 'analyzed').length;
        const skippedCount = results.filter((item) => item.status === 'skipped').length;
        const failedCount = results.filter((item) => item.status === 'failed').length;
        const validEvidence = results.reduce((sum, item) => sum + item.mentions.reduce((count, mention) => count + mention.evidence.filter((e) => e.status === 'valid').length, 0), 0);
        const evidenceTotal = results.reduce((sum, item) => sum + item.mentions.reduce((count, mention) => count + mention.evidence.length, 0), 0);
        const status = failedCount === results.length ? 'failed' : failedCount > 0 ? 'partially_completed' : 'completed';
        const models = [...new Set(results.map((item) => item.modelId).filter((model): model is string => Boolean(model)))];

        await tx.feedbackBatch.update({
          where: { id: batchId },
          data: {
            status,
            finishedAt: new Date(),
            modelMetadata: {
              provider: 'groq',
              modelId: models.join(','),
              promptVersion: STUDENT_FEEDBACK_INTELLIGENCE_PROMPT_VERSION,
              promptFingerprint: STUDENT_FEEDBACK_INTELLIGENCE_PROMPT_FINGERPRINT,
              pipelineVersion: STUDENT_FEEDBACK_INTELLIGENCE_PIPELINE_VERSION,
              schemaVersion: STUDENT_FEEDBACK_INTELLIGENCE_SCHEMA_VERSION,
              taxonomyVersion: STUDENT_FEEDBACK_INTELLIGENCE_SCHEMA_VERSION,
              decoding: { temperature: 0, jsonMode: true, maxCompletionTokens: 4096 },
            },
            stats: {
              totalFeedbacks: results.length,
              processedFeedbacks: results.length,
              progressPercent: 100,
              analyzedFeedbacks: analyzedCount,
              skippedFeedbacks: skippedCount,
              failedFeedbacks: failedCount,
              totalFindings: consolidatedGroups.length,
              validEvidenceCount: validEvidence,
              invalidEvidenceCount: evidenceTotal - validEvidence,
            },
          },
        });
      });
    } catch (error) {
      await this.prisma.feedbackBatch.update({
        where: { id: batchId },
        data: { status: 'failed', errorMessage: error instanceof Error ? error.message.slice(0, 500) : 'Persistence failed.', finishedAt: new Date() },
      });
      throw error;
    }

    const analysed = results.filter((item) => item.status === 'analyzed').length;
    const skipped = results.filter((item) => item.status === 'skipped').length;
    const failed = results.filter((item) => item.status === 'failed').length;
    return { batchId, status: failed === results.length ? 'failed' : failed > 0 ? 'partially_completed' : 'completed', totalFeedbacks: results.length, analyzed: analysed, skipped, failed, findings: consolidatedGroups.length };
    } catch (error) {
      await this.prisma.feedbackBatch.updateMany({
        where: { id: batchId, status: 'processing' },
        data: {
          status: 'failed',
          errorMessage: error instanceof Error ? error.message.slice(0, 500) : 'Unexpected worker failure.',
          finishedAt: new Date(),
        },
      });
      throw error;
    }
  }
}
