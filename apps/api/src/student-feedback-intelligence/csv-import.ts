import { randomUUID } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import { STUDENT_FEEDBACK_INTELLIGENCE_CSV_MAX_BYTES } from './csv-upload.js';

export type FeedbackResponseStage = 'initial' | 'follow_up';
export type FeedbackRespondentGroup =
  | 'affected_students'
  | 'unaffected_users'
  | 'potentially_affected_students'
  | 'previously_resolved_cases';

export interface FeedbackCsvRecord {
  feedbackId: string;
  feedbackIdGenerated: boolean;
  questionId: string | null;
  questionText: string | null;
  diagnosticDimension: 'condition' | 'frequency' | 'impact' | 'reason' | 'resolution_status' | null;
  respondentId: string | null;
  respondentGroups: FeedbackRespondentGroup[];
  groupEligibleCounts: Partial<Record<FeedbackRespondentGroup, number>> | null;
  commentText: string;
  languageHint: string | null;
  submittedAt?: Date;
  responseStage: FeedbackResponseStage | null;
  formId: string | null;
  respondentGroup: FeedbackRespondentGroup | null;
  relatedFindingCode: string | null;
  ratingScore: number | null;
  ratingScaleMin: number | null;
  ratingScaleMax: number | null;
}

const FORM_IDS = new Set(['FORM-1', 'FORM-2A', 'FORM-2B', 'FORM-2C']);
const DIAGNOSTIC_DIMENSIONS = new Set(['condition', 'frequency', 'impact', 'reason', 'resolution_status']);
const RESPONDENT_GROUPS = new Set<FeedbackRespondentGroup>([
  'affected_students',
  'unaffected_users',
  'potentially_affected_students',
  'previously_resolved_cases',
]);

function optionalNumber(value: string | undefined, field: string, line: number): number | null {
  const raw = (value ?? '').trim();
  if (!raw) return null;
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)) {
    throw new Error('Invalid numeric value for ' + field + ' in CSV row ' + line + '.');
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) throw new Error('Invalid numeric value for ' + field + ' in CSV row ' + line + '.');
  return parsed;
}

/**
 * Parse and validate CSV at the import boundary. Only comment_text is required.
 * Rating scores are metadata and are never included in the LLM comment payload.
 */
export function parseFeedbackCsv(buffer: Buffer): FeedbackCsvRecord[] {
  if (buffer.byteLength > STUDENT_FEEDBACK_INTELLIGENCE_CSV_MAX_BYTES) {
    throw new Error('The uploaded CSV exceeds the 10 MiB size limit.');
  }

  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new Error('The CSV must use valid UTF-8 encoding.');
  }

  let rows: string[][];
  try {
    rows = parse(decoded, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: false,
    }) as string[][];
  } catch {
    throw new Error('The uploaded CSV is malformed or has inconsistent columns.');
  }

  if (!rows.length) throw new Error('The CSV is empty or has no header.');
  const headers = rows[0].map((header) => String(header ?? '').trim().toLowerCase());
  if (headers.some((header) => !header)) throw new Error('CSV headers cannot be empty.');
  if (new Set(headers).size !== headers.length) throw new Error('CSV headers must be unique.');

  const required = ['comment_text'];
  const missing = required.filter((name) => !headers.includes(name));
  if (missing.length) throw new Error('Missing required CSV headers: ' + missing.join(', ') + '.');

  const index = (name: string) => headers.indexOf(name);
  const valueAt = (row: string[], name: string) => {
    const column = index(name);
    return column >= 0 ? String(row[column] ?? '') : '';
  };
  const records = rows.slice(1);
  if (!records.length) throw new Error('The CSV has no feedback records.');
  if (records.length > 5000) throw new Error('A batch may contain at most 5,000 feedback records.');

  const seen = new Set<string>();
  return records.map((row, rowIndex) => {
    const line = rowIndex + 2;
    const suppliedFeedbackId = valueAt(row, 'feedback_id').trim();
    const feedbackIdGenerated = !suppliedFeedbackId;
    let feedbackId = suppliedFeedbackId;
    if (feedbackIdGenerated) {
      do {
        feedbackId = 'AUTO-' + randomUUID().toUpperCase();
      } while (seen.has(feedbackId));
    }

    const rawQuestionId = valueAt(row, 'question_id').trim();
    const questionId = rawQuestionId || null;
    const questionText = valueAt(row, 'question_text').trim() || null;
    const rawDiagnosticDimension = valueAt(row, 'diagnostic_dimension').trim().toLowerCase();
    const diagnosticDimension = rawDiagnosticDimension || null;
    if (diagnosticDimension && !DIAGNOSTIC_DIMENSIONS.has(diagnosticDimension)) {
      throw new Error('Invalid diagnostic_dimension in CSV row ' + line + '. Use condition, frequency, impact, reason, or resolution_status.');
    }
    if (questionText && questionText.length > 2000) {
      throw new Error('question_text exceeds the 2,000-character limit in CSV row ' + line + '.');
    }
    const respondentId = valueAt(row, 'respondent_id').trim() || null;
    if (respondentId && respondentId.length > 100) {
      throw new Error('respondent_id exceeds the 100-character limit in CSV row ' + line + '. Use a pseudonymous identifier only.');
    }
    if (respondentId && respondentId.includes('@')) {
      throw new Error('respondent_id must be pseudonymous and must not contain an email address in CSV row ' + line + '.');
    }
    const commentText = valueAt(row, 'comment_text');

    if (seen.has(feedbackId)) throw new Error('Duplicate feedback_id in CSV row ' + line + '.');
    if (
      feedbackId.length > 100 ||
      (questionId !== null && questionId.length > 100) ||
      commentText.length > 20000
    ) {
      throw new Error('CSV row ' + line + ' exceeds a field length limit.');
    }
    seen.add(feedbackId);

    let submittedAt: Date | undefined;
    const rawDate = valueAt(row, 'submitted_at').trim();
    if (rawDate) {
      submittedAt = new Date(rawDate);
      if (Number.isNaN(submittedAt.getTime())) {
        throw new Error('Invalid submitted_at in CSV row ' + line + '.');
      }
    }

    const rawLanguage = valueAt(row, 'language_hint').trim();
    const rawFormId = valueAt(row, 'form_id').trim().toUpperCase();
    const formId = rawFormId || null;
    if (formId && !FORM_IDS.has(formId)) {
      throw new Error('Invalid form_id in CSV row ' + line + '. Use FORM-1, FORM-2A, FORM-2B, or FORM-2C.');
    }

    const rawStage = valueAt(row, 'response_stage').trim().toLowerCase();
    if (rawStage && rawStage !== 'initial' && rawStage !== 'follow_up') {
      throw new Error('Invalid response_stage in CSV row ' + line + '. Use initial or follow_up.');
    }
    const inferredStage: FeedbackResponseStage | null = formId
      ? formId === 'FORM-1' ? 'initial' : 'follow_up'
      : null;
    const responseStage = (rawStage || inferredStage) as FeedbackResponseStage | null;
    if (formId && responseStage && inferredStage !== responseStage) {
      throw new Error('form_id and response_stage conflict in CSV row ' + line + '.');
    }

    const rawGroup = valueAt(row, 'respondent_group').trim().toLowerCase();
    const respondentGroup = rawGroup || null;
    const rawGroups = valueAt(row, 'respondent_groups').trim().toLowerCase();
    const respondentGroups = [...new Set([
      ...(rawGroups ? rawGroups.split(/[;|]/) : []),
      ...(rawGroup ? [rawGroup] : []),
    ].map((group) => group.trim()).filter(Boolean))] as FeedbackRespondentGroup[];
    if (respondentGroup && !RESPONDENT_GROUPS.has(respondentGroup as FeedbackRespondentGroup)) {
      throw new Error('Invalid respondent_group in CSV row ' + line + '.');
    }
    const invalidGroups = respondentGroups.filter((group) => !RESPONDENT_GROUPS.has(group));
    if (invalidGroups.length) {
      throw new Error('Invalid respondent_groups in CSV row ' + line + ': ' + invalidGroups.join(', ') + '.');
    }
    if (respondentGroups.length > 4) throw new Error('A feedback record may belong to at most four respondent groups.');
    let groupEligibleCounts: Partial<Record<FeedbackRespondentGroup, number>> | null = null;
    const rawEligibleCounts = valueAt(row, 'group_eligible_counts').trim();
    if (rawEligibleCounts) {
      let parsedEligibleCounts: unknown;
      try {
        parsedEligibleCounts = JSON.parse(rawEligibleCounts);
      } catch {
        throw new Error('group_eligible_counts must be a JSON object in CSV row ' + line + '.');
      }
      if (!parsedEligibleCounts || typeof parsedEligibleCounts !== 'object' || Array.isArray(parsedEligibleCounts)) {
        throw new Error('group_eligible_counts must be a JSON object in CSV row ' + line + '.');
      }
      const entries = Object.entries(parsedEligibleCounts as Record<string, unknown>);
      const result: Partial<Record<FeedbackRespondentGroup, number>> = {};
      for (const [group, count] of entries) {
        if (!RESPONDENT_GROUPS.has(group as FeedbackRespondentGroup)) {
          throw new Error('Invalid group in group_eligible_counts in CSV row ' + line + '.');
        }
        if (!Number.isSafeInteger(count) || Number(count) < 0 || Number(count) > 100000000) {
          throw new Error('Eligible counts must be non-negative whole numbers in CSV row ' + line + '.');
        }
        result[group as FeedbackRespondentGroup] = Number(count);
      }
      groupEligibleCounts = result;
    }

    const relatedFindingCode = valueAt(row, 'related_finding_code').trim() || null;
    if (relatedFindingCode && relatedFindingCode.length > 100) {
      throw new Error('related_finding_code exceeds the 100-character limit in CSV row ' + line + '.');
    }
    if (relatedFindingCode && responseStage !== 'follow_up') {
      throw new Error('related_finding_code is only allowed for follow-up responses in CSV row ' + line + '.');
    }

    const ratingScore = optionalNumber(valueAt(row, 'rating_score'), 'rating_score', line);
    let ratingScaleMin = optionalNumber(valueAt(row, 'rating_scale_min'), 'rating_scale_min', line);
    let ratingScaleMax = optionalNumber(valueAt(row, 'rating_scale_max'), 'rating_scale_max', line);
    if (ratingScore === null && (ratingScaleMin !== null || ratingScaleMax !== null)) {
      throw new Error('Rating scale values require rating_score in CSV row ' + line + '.');
    }
    if (ratingScore !== null) {
      ratingScaleMin ??= 1;
      ratingScaleMax ??= 5;
      if (ratingScaleMin >= ratingScaleMax) {
        throw new Error('rating_scale_min must be lower than rating_scale_max in CSV row ' + line + '.');
      }
      if (ratingScore < ratingScaleMin || ratingScore > ratingScaleMax) {
        throw new Error('rating_score must be within the declared rating scale in CSV row ' + line + '.');
      }
    }

    return {
      feedbackId,
      feedbackIdGenerated,
      questionId,
      questionText,
      diagnosticDimension: diagnosticDimension as FeedbackCsvRecord['diagnosticDimension'],
      respondentId,
      respondentGroups,
      groupEligibleCounts,
      commentText,
      languageHint: rawLanguage ? rawLanguage.slice(0, 20) : null,
      ...(submittedAt ? { submittedAt } : {}),
      responseStage,
      formId,
      respondentGroup: respondentGroup as FeedbackRespondentGroup | null,
      relatedFindingCode,
      ratingScore,
      ratingScaleMin,
      ratingScaleMax,
    };
  });
}
