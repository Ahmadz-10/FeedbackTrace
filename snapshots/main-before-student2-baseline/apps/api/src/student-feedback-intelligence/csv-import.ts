import { randomUUID } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import { STUDENT_FEEDBACK_INTELLIGENCE_CSV_MAX_BYTES } from './csv-upload.js';

export interface FeedbackCsvRecord {
  feedbackId: string;
  feedbackIdGenerated: boolean;
  questionId: string | null;
  commentText: string;
  languageHint: string | null;
  submittedAt?: Date;
}

/**
 * Parse and validate the CSV at the import boundary.
 * Comment text is the only required source column. Missing identifiers are
 * represented explicitly: feedback IDs are generated and question IDs stay null.
 * The source comment is preserved verbatim; only metadata fields are trimmed.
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
  const records = rows.slice(1);
  if (!records.length) throw new Error('The CSV has no feedback records.');
  if (records.length > 5000) throw new Error('A batch may contain at most 5,000 feedback records.');

  const seen = new Set<string>();
  return records.map((row, rowIndex) => {
    const line = rowIndex + 2;
    const suppliedFeedbackId = index('feedback_id') >= 0
      ? String(row[index('feedback_id')] ?? '').trim()
      : '';
    const feedbackIdGenerated = !suppliedFeedbackId;
    let feedbackId = suppliedFeedbackId;
    if (feedbackIdGenerated) {
      do {
        feedbackId = 'AUTO-' + randomUUID().toUpperCase();
      } while (seen.has(feedbackId));
    }

    const rawQuestionId = index('question_id') >= 0
      ? String(row[index('question_id')] ?? '').trim()
      : '';
    const questionId = rawQuestionId || null;
    const commentText = String(row[index('comment_text')] ?? '');

    if (seen.has(feedbackId)) {
      throw new Error('Duplicate feedback_id in CSV row ' + line + '.');
    }
    if (
      feedbackId.length > 100 ||
      (questionId !== null && questionId.length > 100) ||
      commentText.length > 20000
    ) {
      throw new Error('CSV row ' + line + ' exceeds a field length limit.');
    }
    seen.add(feedbackId);

    let submittedAt: Date | undefined;
    const rawDate = index('submitted_at') >= 0 ? String(row[index('submitted_at')] ?? '').trim() : '';
    if (rawDate) {
      submittedAt = new Date(rawDate);
      if (Number.isNaN(submittedAt.getTime())) {
        throw new Error('Invalid submitted_at in CSV row ' + line + '.');
      }
    }

    const rawLanguage = index('language_hint') >= 0 ? String(row[index('language_hint')] ?? '').trim() : '';
    return {
      feedbackId,
      feedbackIdGenerated,
      questionId,
      commentText,
      languageHint: rawLanguage ? rawLanguage.slice(0, 20) : null,
      ...(submittedAt ? { submittedAt } : {}),
    };
  });
}
