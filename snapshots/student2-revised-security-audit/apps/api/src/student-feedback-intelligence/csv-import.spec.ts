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
      questionText: null,
      diagnosticDimension: null,
      respondentId: null,
      respondentGroups: [],
      groupEligibleCounts: null,
      commentText: ' antrean lama ',
      languageHint: 'id',
      responseStage: null,
      formId: null,
      respondentGroup: null,
      relatedFindingCode: null,
      ratingScore: null,
      ratingScaleMin: null,
      ratingScaleMax: null,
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


describe('Student 2 rating and two-stage CSV metadata', () => {
  it('preserves rating, scale, stage, form and respondent-group metadata', () => {
    const rows = parseFeedbackCsv(csv(
      'feedback_id,question_id,comment_text,rating_score,rating_scale_min,rating_scale_max,response_stage,form_id,respondent_group\n' +
      'F-1,Q-1,"Prosesnya cukup jelas",8,0,10,follow_up,FORM-2A,affected_students',
    ));
    expect(rows[0]).toMatchObject({
      feedbackId: 'F-1', questionId: 'Q-1', ratingScore: 8,
      ratingScaleMin: 0, ratingScaleMax: 10,
      responseStage: 'follow_up', formId: 'FORM-2A', respondentGroup: 'affected_students',
    });
  });

  it('defaults rating scale to 1–5 when a score is supplied without scale columns', () => {
    const [row] = parseFeedbackCsv(csv('comment_text,rating_score\nLayanan cepat,4'));
    expect(row).toMatchObject({ ratingScore: 4, ratingScaleMin: 1, ratingScaleMax: 5 });
  });

  it('infers response stage from the form ID when stage is omitted', () => {
    const [initial] = parseFeedbackCsv(csv('comment_text,form_id\nKomentar,FORM-1'));
    const [followUp] = parseFeedbackCsv(csv('comment_text,form_id\nKomentar,FORM-2B'));
    expect(initial.responseStage).toBe('initial');
    expect(followUp.responseStage).toBe('follow_up');
  });

  it('rejects ratings outside the declared scale and invalid scale definitions', () => {
    expect(() => parseFeedbackCsv(csv('comment_text,rating_score\nKomentar,6'))).toThrow(/within the declared rating scale/);
    expect(() => parseFeedbackCsv(csv('comment_text,rating_score,rating_scale_min,rating_scale_max\nKomentar,4,5,1'))).toThrow(/lower than/);
    expect(() => parseFeedbackCsv(csv('comment_text,rating_score\nKomentar,high'))).toThrow(/numeric value/);
    expect(() => parseFeedbackCsv(csv('comment_text,rating_scale_min\nKomentar,0'))).toThrow(/require rating_score/);
  });

  it('accepts related_finding_code only for follow-up responses', () => {
    const [row] = parseFeedbackCsv(csv(
      'comment_text,response_stage,form_id,related_finding_code\nFollow-up comment,follow_up,FORM-2A,FND-INITIAL-001',
    ));
    expect(row.relatedFindingCode).toBe('FND-INITIAL-001');
    expect(() => parseFeedbackCsv(csv(
      'comment_text,response_stage,form_id,related_finding_code\nInitial comment,initial,FORM-1,FND-INITIAL-001',
    ))).toThrow(/only allowed for follow-up/);
  });

  it('imports question wording, diagnostic focus and pseudonymous respondent groups', () => {
    const [row] = parseFeedbackCsv(csv(
      'feedback_id,comment_text,response_stage,form_id,question_text,diagnostic_dimension,respondent_id,respondent_groups\n' +
      'F-2,Antrean masih lama,follow_up,FORM-2A,"Seberapa sering Anda mengalami antrean panjang?",frequency,R-100,affected_students;potentially_affected_students',
    ));
    expect(row).toMatchObject({
      questionText: 'Seberapa sering Anda mengalami antrean panjang?',
      diagnosticDimension: 'frequency',
      respondentId: 'R-100',
      respondentGroups: ['affected_students', 'potentially_affected_students'],
    });
  });

  it('unions the legacy respondent_group with additional group memberships', () => {
    const [row] = parseFeedbackCsv(csv(
      'comment_text,respondent_group,respondent_groups\nKomentar,affected_students,potentially_affected_students',
    ));
    expect(row.respondentGroups).toEqual(['potentially_affected_students', 'affected_students']);
  });

  it('rejects an email address in the pseudonymous respondent ID field', () => {
    expect(() => parseFeedbackCsv(csv('comment_text,respondent_id\nKomentar,student@example.com'))).toThrow(/must be pseudonymous/);
  });

  it('accepts group eligible counts for defensible response coverage', () => {
    const [row] = parseFeedbackCsv(csv(
      'comment_text,respondent_group,group_eligible_counts\n' +
      'Antrean masih lama,affected_students,"{""affected_students"":120}"',
    ));
    expect(row.groupEligibleCounts).toEqual({ affected_students: 120 });
  });

  it('rejects malformed or negative group eligible counts', () => {
    expect(() => parseFeedbackCsv(csv('comment_text,group_eligible_counts\nKomentar,not-json'))).toThrow(/JSON object/);
    expect(() => parseFeedbackCsv(csv('comment_text,group_eligible_counts\nKomentar,"{""affected_students"":-2}"'))).toThrow(/non-negative whole numbers/);
  });

  it('rejects unsupported diagnostic dimensions, overlong questions and invalid group metadata', () => {
    expect(() => parseFeedbackCsv(csv('comment_text,diagnostic_dimension\nKomentar,unknown'))).toThrow(/diagnostic_dimension/);
    expect(() => parseFeedbackCsv(csv('comment_text,question_text\nKomentar,' + 'x'.repeat(2001)))).toThrow(/question_text/);
    expect(() => parseFeedbackCsv(csv('comment_text,respondent_groups\nKomentar,affected_students;unknown'))).toThrow(/respondent_groups/);
    expect(() => parseFeedbackCsv(csv('comment_text,respondent_id\nKomentar,' + 'x'.repeat(101)))).toThrow(/respondent_id/);
  });

  it('rejects conflicting stage/form pairs and unknown respondent groups', () => {
    expect(() => parseFeedbackCsv(csv('comment_text,response_stage,form_id\nKomentar,initial,FORM-2A'))).toThrow(/conflict/);
    expect(() => parseFeedbackCsv(csv('comment_text,respondent_group\nKomentar,all_students'))).toThrow(/respondent_group/);
  });
});
