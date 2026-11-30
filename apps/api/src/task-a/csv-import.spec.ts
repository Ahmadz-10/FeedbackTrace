import { describe, expect, it } from 'vitest';
import { parseFeedbackCsv } from './csv-import.js';

const csv = (value: string) => Buffer.from(value, 'utf8');

describe('Task A CSV import validation', () => {
  it('accepts required headers regardless of case and a UTF-8 BOM', () => {
    const rows = parseFeedbackCsv(csv('\uFEFFFEEDBACK_ID,Question_ID,Comment_Text,language_hint\nF-1,Q-1," antrean lama ",id'));
    expect(rows).toEqual([{
      feedbackId: 'F-1', questionId: 'Q-1', commentText: ' antrean lama ',
      languageHint: 'id', 
    }]);
  });

  it('rejects missing or duplicate headers', () => {
    expect(() => parseFeedbackCsv(csv('feedback_id,comment_text\nF-1,test'))).toThrow(/Missing required/);
    expect(() => parseFeedbackCsv(csv('feedback_id,FEEDBACK_ID,question_id,comment_text\nF-1,F-2,Q-1,test'))).toThrow(/unique/);
  });

  it('rejects duplicate feedback IDs and missing identifiers', () => {
    expect(() => parseFeedbackCsv(csv('feedback_id,question_id,comment_text\nF-1,Q-1,first\nF-1,Q-2,second'))).toThrow(/Duplicate/);
    expect(() => parseFeedbackCsv(csv('feedback_id,question_id,comment_text\n,Q-1,comment'))).toThrow(/requires/);
  });

  it('rejects invalid dates and overlong comments', () => {
    expect(() => parseFeedbackCsv(csv('feedback_id,question_id,comment_text,submitted_at\nF-1,Q-1,comment,not-a-date'))).toThrow(/submitted_at/);
    expect(() => parseFeedbackCsv(csv('feedback_id,question_id,comment_text\nF-1,Q-1,' + 'x'.repeat(20001)))).toThrow(/length/);
  });

  it('rejects invalid UTF-8 instead of silently replacing bytes', () => {
    expect(() => parseFeedbackCsv(Buffer.from([0xc3, 0x28]))).toThrow(/UTF-8/);
  });

  it('rejects files above the 10 MiB import limit before parsing', () => {
    expect(() => parseFeedbackCsv(Buffer.alloc(10 * 1024 * 1024 + 1))).toThrow(/10 MiB/);
  });

  it('rejects a header-only CSV', () => {
    expect(() => parseFeedbackCsv(csv('feedback_id,question_id,comment_text'))).toThrow(/no feedback records/);
  });
});
