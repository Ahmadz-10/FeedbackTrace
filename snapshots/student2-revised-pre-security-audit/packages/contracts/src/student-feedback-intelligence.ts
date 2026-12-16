import { z } from 'zod';

export const sentimentSchema = z.enum(['positive', 'negative', 'neutral', 'mixed']);
export const sentimentStrengthSchema = z.enum(['low', 'medium', 'high']);
export const reasonTypeSchema = z.enum(['satisfaction_driver', 'dissatisfaction_driver', 'neutral_observation']);
export const findingTypeSchema = z.enum(['service_strength', 'service_weakness', 'mixed', 'observation']);
export const reviewStatusSchema = z.enum(['pending_review', 'approved', 'rejected']);
export const batchStatusSchema = z.enum(['pending', 'processing', 'completed', 'partially_completed', 'failed']);
export const analysisStatusSchema = z.enum(['analyzed', 'skipped', 'failed']);

const optionalFiniteCsvNumberSchema = z.preprocess(
  (value) => value === null || value === undefined || (typeof value === 'string' && value.trim() === '') ? undefined : value,
  z.coerce.number().finite().optional(),
);

const optionalSourceIdentifierSchema = z.preprocess(
  (value) => typeof value === 'string' && value.trim() === '' ? undefined : value,
  z.string().trim().min(1).max(100).optional().nullable(),
);

export const feedbackCsvRowSchema = z.object({
  feedback_id: optionalSourceIdentifierSchema,
  question_id: optionalSourceIdentifierSchema,
  question_text: z.string().trim().min(1).max(2000).optional().nullable(),
  diagnostic_dimension: z.enum(['condition', 'frequency', 'impact', 'reason', 'resolution_status']).optional().nullable(),
  respondent_id: optionalSourceIdentifierSchema,
  respondent_groups: z.string().max(250).optional().nullable(),
  group_eligible_counts: z.string().max(1000).optional().nullable(),
  // Blank comments remain importable so the pipeline can persist a skipped record and quality flag.
  comment_text: z.string().max(20000),
  submitted_at: z.string().optional().nullable(),
  language_hint: z.string().max(20).optional().nullable(),
  response_stage: z.enum(['initial', 'follow_up']).optional().nullable(),
  form_id: z.enum(['FORM-1', 'FORM-2A', 'FORM-2B', 'FORM-2C']).optional().nullable(),
  respondent_group: z.enum([
    'affected_students', 'unaffected_users', 'potentially_affected_students', 'previously_resolved_cases',
  ]).optional().nullable(),
  related_finding_code: optionalSourceIdentifierSchema,
  rating_score: optionalFiniteCsvNumberSchema,
  rating_scale_min: optionalFiniteCsvNumberSchema,
  rating_scale_max: optionalFiniteCsvNumberSchema,
});

export const importBatchSchema = z.object({
  title: z.string().max(255).optional(),
  source: z.string().max(100).optional(),
  surveyPeriod: z.string().trim().min(1).max(50).optional(),
  serviceDomain: z.string().trim().min(1).max(120).optional(),
  taxonomyVersion: z.string().trim().min(1).max(40).optional(),
  allowProposedAspects: z.boolean().optional(),
  maxAspectsPerFeedback: z.number().int().min(1).max(10).optional(),
});

export const studentFeedbackIntelligenceReviewSchema = z.object({
  action: z.enum(['approve', 'edit', 'reject']),
  note: z.string().max(2000).optional(),
  issueTitle: z.string().trim().min(1).max(255).optional(),
  issueSummary: z.string().trim().min(1).max(2000).optional(),
}).superRefine((value, ctx) => {
  if (value.action === 'edit' && !value.issueTitle && !value.issueSummary) {
    ctx.addIssue({ code: 'custom', message: 'An edit must change the title or summary.' });
  }
  if (value.action !== 'edit' && (value.issueTitle || value.issueSummary)) {
    ctx.addIssue({ code: 'custom', message: 'Only edit actions may contain title or summary changes.' });
  }
});

export type Sentiment = z.infer<typeof sentimentSchema>;
export type FindingType = z.infer<typeof findingTypeSchema>;
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;
export type BatchStatus = z.infer<typeof batchStatusSchema>;
export type AnalysisStatus = z.infer<typeof analysisStatusSchema>;
export type ImportBatchInput = z.infer<typeof importBatchSchema>;
export type StudentFeedbackIntelligenceReviewInput = z.infer<typeof studentFeedbackIntelligenceReviewSchema>;

export const STUDENT_FEEDBACK_INTELLIGENCE_SCHEMA_VERSION = '1.1';
export const STUDENT_FEEDBACK_INTELLIGENCE_PROMPT_VERSION = 'extraction_v7';
export const STUDENT_FEEDBACK_INTELLIGENCE_PIPELINE_VERSION = 'student-feedback-intelligence-node-1.2.0';

export const diagnosticDimensionSchema = z.enum(['condition', 'frequency', 'impact', 'reason', 'resolution_status']);
export const findingRelationshipTypeSchema = z.enum(['confirmed', 'expanded', 'contradicted', 'resolved', 'not_confirmed', 'new']);


export const ASPECT_TAXONOMY = [
  { code: 'procedure_clarity', name: 'Kejelasan prosedur', keywords: ['prosedur', 'alur', 'langkah', 'procedure', 'process'] },
  { code: 'information_consistency', name: 'Konsistensi informasi', keywords: ['informasi', 'berbeda', 'information'] },
  { code: 'service_speed', name: 'Kecepatan layanan', keywords: ['antre', 'antrian', 'tunggu', 'lama', 'cepat', 'waiting', 'queue'] },
  { code: 'staff_responsiveness', name: 'Daya tanggap petugas', keywords: ['respon', 'respons', 'membalas', 'tanggapan', 'response'] },
  { code: 'staff_professionalism', name: 'Profesionalisme petugas', keywords: ['ramah', 'sopan', 'petugas', 'staff', 'profesional'] },
  { code: 'service_accessibility', name: 'Aksesibilitas layanan', keywords: ['akses', 'lokasi', 'jam layanan', 'access'] },
  { code: 'digital_service_usability', name: 'Kemudahan layanan digital', keywords: ['portal', 'website', 'aplikasi', 'login', 'sistem', 'system'] },
  { code: 'requirement_clarity', name: 'Kejelasan persyaratan', keywords: ['syarat', 'dokumen', 'persyaratan', 'requirement'] },
  { code: 'service_availability', name: 'Ketersediaan layanan', keywords: ['tutup', 'jadwal', 'tersedia', 'kuota', 'availability'] },
  { code: 'other', name: 'Lainnya', keywords: [] },
] as const;

export const REASON_CATEGORIES = [
  'unclear_instructions', 'conflicting_information', 'long_waiting_time',
  'slow_or_no_response', 'unhelpful_or_unprofessional_staff', 'hard_to_access',
  'system_technical_issue', 'clear_guidance', 'fast_service',
  'helpful_professional_staff', 'other_reason',
] as const;

export const aspectCodeSchema = z.enum(ASPECT_TAXONOMY.map((aspect) => aspect.code) as [string, ...string[]]);
export const reasonCategorySchema = z.enum(REASON_CATEGORIES);

export const studentFeedbackIntelligenceApprovedFindingSchema = z.object({
  findingId: z.string().min(1),
  reviewStatus: z.literal('approved'),
  aspectCode: z.string().min(1).max(80),
  issueTitle: z.string().min(1).max(255),
  issueSummary: z.string().min(1),
  uniqueFeedbackCount: z.number().int().nonnegative(),
  sentimentDistribution: z.record(z.string(), z.number().int().nonnegative()),
});

export type StudentFeedbackIntelligenceApprovedFinding = z.infer<typeof studentFeedbackIntelligenceApprovedFindingSchema>;
