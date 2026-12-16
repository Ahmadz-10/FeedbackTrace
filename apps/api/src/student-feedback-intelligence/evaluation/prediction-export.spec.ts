import { describe, expect, it } from 'vitest';
import {
  aggregateMentionSentiment,
  assertPredictionRowsMatchGold,
  buildStudent2PredictionRows,
  type ExportFeedbackRecord,
} from './prediction-export.js';

const record: ExportFeedbackRecord = {
  feedbackId: 'S2-001',
  commentText: 'Petugas ramah tetapi antrean tetap panjang.',
  analysis: {
    status: 'analyzed',
    aspectMentions: [
      {
        aspectCode: 'staff_professionalism',
        sentiment: 'positive',
        reasonCategory: 'helpful_professional_staff',
        evidence: [{ quote: 'Petugas ramah', startChar: 0, endChar: 13, status: 'valid' }],
      },
      {
        aspectCode: 'service_speed',
        sentiment: 'negative',
        reasonCategory: 'long_waiting_time',
        evidence: [{ quote: 'antrean tetap panjang', startChar: 21, endChar: 43, status: 'valid' }],
      },
    ],
  },
  findingLinks: [{
    finding: {
      findingCode: 'FND-1',
      singleFeedbackSupport: true,
      minorityViews: [{ feedback_id: 'S2-002', sentiment: 'positive', summary: 'Antrean bergerak cepat.' }],
      feedbackLinks: [{ feedbackRecord: { feedbackId: 'S2-001' } }, { feedbackRecord: { feedbackId: 'S2-002' } }],
    },
  }],
};

describe('Student 2 prediction export', () => {
  it('aggregates per-aspect polarity into the overall gold sentiment convention', () => {
    expect(aggregateMentionSentiment([
      { aspectCode: 'a', sentiment: 'positive', reasonCategory: 'r', evidence: [] },
      { aspectCode: 'b', sentiment: 'negative', reasonCategory: 'r', evidence: [] },
    ])).toBe('mixed');
    expect(aggregateMentionSentiment([
      { aspectCode: 'a', sentiment: 'positive', reasonCategory: 'r', evidence: [] },
      { aspectCode: 'b', sentiment: 'neutral', reasonCategory: 'r', evidence: [] },
    ])).toBe('positive');
    expect(aggregateMentionSentiment([
      { aspectCode: 'a', sentiment: 'neutral', reasonCategory: 'r', evidence: [] },
    ])).toBe('neutral');
  });

  it('exports aspects, reasons, evidence, multiple finding memberships and references', () => {
    const [row] = buildStudent2PredictionRows([record]);
    expect(row.sentiment).toBe('mixed');
    expect(row.aspects).toEqual(['service_speed', 'staff_professionalism']);
    expect(row.reason_categories).toEqual(['helpful_professional_staff', 'long_waiting_time']);
    expect(row.evidence_quotes).toEqual(['Petugas ramah', 'antrean tetap panjang']);
    expect(row.finding_group_ids).toEqual(['FND-1']);
    expect(row.reference_feedback_ids).toEqual(['S2-001', 'S2-002']);
    expect(row.single_feedback_support).toBe(true);
    expect(row.minority_feedback_ids).toEqual(['S2-002']);
  });

  it('rejects records without successful analysis but exports diagnostic-only follow-up rows', () => {
    expect(() => buildStudent2PredictionRows([{ ...record, analysis: null }])).toThrow(/successful analysis/);
    const [row] = buildStudent2PredictionRows([{
      ...record,
      analysis: {
        status: 'analyzed',
        aspectMentions: [],
        diagnosticFindings: {
          condition: { status: 'stated', value: 'Portal tidak dapat dibuka', evidenceQuote: 'Portal tidak dapat dibuka' },
          frequency: { status: 'not_stated' },
        },
        findingRelationship: { type: 'confirmed', explanation: 'The issue is explicitly repeated.', evidenceQuote: 'Portal tidak dapat dibuka' },
      },
    }]);
    expect(row.sentiment).toBeNull();
    expect(row.aspects).toEqual([]);
    expect(row.diagnostic_findings?.condition).toMatchObject({
      status: 'stated', value: 'Portal tidak dapat dibuka', evidence_quote: 'Portal tidak dapat dibuka',
    });
    expect(row.finding_relationship).toMatchObject({ type: 'confirmed', evidence_quote: 'Portal tidak dapat dibuka' });
  });

  it('requires exact IDs and unchanged source text against the gold set', () => {
    const rows = buildStudent2PredictionRows([record]);
    expect(() => assertPredictionRowsMatchGold(rows, [
      { feedback_id: 'S2-001', text: record.commentText },
    ])).not.toThrow();
    expect(() => assertPredictionRowsMatchGold(rows, [
      { feedback_id: 'S2-002', text: 'other' },
    ])).toThrow(/exactly match gold IDs/);
    expect(() => assertPredictionRowsMatchGold(rows, [
      { feedback_id: 'S2-001', text: 'different' },
    ])).toThrow(/text differs/);
  });
});
