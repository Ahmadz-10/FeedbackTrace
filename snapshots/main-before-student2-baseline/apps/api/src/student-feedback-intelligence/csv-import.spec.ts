import { describe, expect, it } from 'vitest';
import { parseFeedbackCsv } from './csv-import.js';

const csv = (value: string) => Buffer.from(value, 'utf8');

describe('Student 2 CSV import validation', () => {
  it('accepts source identifiers, case-insensitive headers, and a UTF-8 BOM', () => {
    const rows = parseFeedbackCsv(csv('\uFEFFFEEDBACK_ID,Question_ID,Comment_Text,language_hint\nF-1,Q-1," antrean lama ",id'));
    expect(rows).toEqual([{
      feedbackId: 'F-1',
      feedbackIdGenerated: false,
      questionId: 'Q-1',
      commentText: ' antrean lama ',
      languageHint: 'id',
    }]);
  });

  it('accepts a comments-only CSV and generates unique traceable feedback IDs', () => {
    const rows = parseFeedbackCsv(csv('comment_text\nAntrian lama\nPetugas ramah'));

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      feedbackIdGenerated: true,
      questionId: null,
      commentText: 'Antrian lama',
      languageHint: null,
    });
    expect(rows[0].feedbackId).toMatch(/^AUTO-[0-9A-F-]{36}$/);
    expect(rows[1].feedbackId).toMatch(/^AUTO-[0-9A-F-]{36}$/);
    expect(rows[1].feedbackId).not.toBe(rows[0].feedbackId);
  });

  it('generates a missing feedback ID while preserving a supplied question ID', () => {
    const rows = parseFeedbackCsv(csv('question_id,comment_text\nQ-1,Comment'));
    expect(rows[0]).toMatchObject({
      feedbackIdGenerated: true,
      questionId: 'Q-1',
      commentText: 'Comment',
    });
  });

  it('accepts a supplied feedback ID without a question ID', () => {
    const rows = parseFeedbackCsv(csv('feedback_id,comment_text\nF-1,Comment'));
    expect(rows[0]).toMatchObject({
      feedbackId: 'F-1',
      feedbackIdGenerated: false,
      questionId: null,
    });
  });

  it('rejects a missing comment_text header and duplicate headers', () => {
    expect(() => parseFeedbackCsv(csv('feedback_id,question_id\nF-1,Q-1'))).toThrow(/Missing required.*comment_text/);
    expect(() => parseFeedbackCsv(csv('comment_text,COMMENT_TEXT\ntest,test'))).toThrow(/unique/);
  });

  it('rejects duplicate supplied feedback IDs', () => {
    expect(() => parseFeedbackCsv(csv('feedback_id,question_id,comment_text\nF-1,Q-1,first\nF-1,Q-2,second'))).toThrow(/Duplicate/);
  });

  it('treats blank optional identifiers as missing', () => {
    const rows = parseFeedbackCsv(csv('feedback_id,question_id,comment_text\n , ,Comment'));
    expect(rows[0]).toMatchObject({
      feedbackIdGenerated: true,
      questionId: null,
      commentText: 'Comment',
    });
  });

  it('rejects invalid dates and overlong comments', () => {
    expect(() => parseFeedbackCsv(csv('comment_text,submitted_at\ncomment,not-a-date'))).toThrow(/submitted_at/);
    expect(() => parseFeedbackCsv(csv('comment_text\n' + 'x'.repeat(20001)))).toThrow(/length/);
  });

  it('rejects invalid UTF-8 instead of silently replacing bytes', () => {
    expect(() => parseFeedbackCsv(Buffer.from([0xc3, 0x28]))).toThrow(/UTF-8/);
  });

  it('rejects files above the 10 MiB import limit before parsing', () => {
    expect(() => parseFeedbackCsv(Buffer.alloc(10 * 1024 * 1024 + 1))).toThrow(/10 MiB/);
  });

  it('rejects a header-only CSV', () => {
    expect(() => parseFeedbackCsv(csv('comment_text'))).toThrow(/no feedback records/);
  });
});
