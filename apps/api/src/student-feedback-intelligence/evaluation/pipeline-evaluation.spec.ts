import { describe, expect, it } from 'vitest';
import { evaluateStudentFeedbackIntelligencePipeline } from './pipeline-evaluation.js';
import type { PipelineEvaluationRow } from './pipeline-evaluation.js';

const gold: PipelineEvaluationRow[] = [
  {
    feedback_id: 'F-1',
    text: 'Petugas ramah tetapi antrean lama.',
    sentiment: 'mixed',
    aspects: ['staff_professionalism', 'service_speed'],
    reason_categories: ['helpful_professional_staff', 'long_waiting_time'],
    evidence_quotes: ['Petugas ramah', 'antrean lama'],
    finding_group_id: 'G-SPEED',
    expected_reference_feedback_ids: ['F-1', 'F-2'],
    minority_feedback_ids: ['F-3'],
  },
  {
    feedback_id: 'F-2',
    text: 'Antrean lama.',
    sentiment: 'negative',
    aspects: ['service_speed'],
    reason_categories: ['long_waiting_time'],
    evidence_quotes: ['Antrean lama'],
    finding_group_id: 'G-SPEED',
    expected_reference_feedback_ids: ['F-1', 'F-2'],
  },
  {
    feedback_id: 'F-3',
    text: 'Petugas membantu.',
    sentiment: 'positive',
    aspects: ['staff_professionalism'],
    reason_categories: ['helpful_professional_staff'],
    evidence_quotes: ['Petugas membantu'],
    finding_group_id: 'G-STAFF',
    expected_reference_feedback_ids: ['F-3'],
    single_feedback_support: true,
  },
];

const predictions: PipelineEvaluationRow[] = [
  {
    feedback_id: 'F-1',
    text: 'Petugas ramah tetapi antrean lama.',
    sentiment: 'mixed',
    aspects: ['staff_professionalism', 'service_speed'],
    reason_categories: ['helpful_professional_staff', 'long_waiting_time'],
    evidence: [
      { quote: 'Petugas ramah', start_char: 0, end_char: 13 },
      { quote: 'antrean lama', start_char: 21, end_char: 33 },
    ],
    finding_group_id: 'P-SPEED',
    reference_feedback_ids: ['F-1', 'F-2'],
    minority_feedback_ids: ['F-3'],
  },
  {
    feedback_id: 'F-2',
    text: 'Antrean lama.',
    sentiment: 'negative',
    aspects: ['service_speed'],
    reason_categories: ['long_waiting_time'],
    evidence: [{ quote: 'Antrean lama', start_char: 0, end_char: 12 }],
    finding_group_id: 'P-SPEED',
    reference_feedback_ids: ['F-1', 'F-2'],
  },
  {
    feedback_id: 'F-3',
    text: 'Petugas membantu.',
    sentiment: 'positive',
    aspects: ['staff_professionalism'],
    reason_categories: ['helpful_professional_staff'],
    evidence: [{ quote: 'Petugas membantu', start_char: 0, end_char: 16 }],
    finding_group_id: 'P-STAFF',
    reference_feedback_ids: ['F-3'],
    single_feedback_support: true,
  },
];

describe('Student 2 pipeline evaluation', () => {
  it('compares sentiment, multi-aspect, reason, evidence, grouping, singleton and minority annotations', () => {
    const result = evaluateStudentFeedbackIntelligencePipeline(gold, predictions);
    expect(result.records).toBe(3);
    expect(result.sentiment?.accuracy).toBe(1);
    expect(result.aspects.microF1).toBe(1);
    expect(result.reasons?.microF1).toBe(1);
    expect(result.evidence.validity.validRate).toBe(1);
    expect(result.evidence.exactMatch?.f1).toBe(1);
    expect(result.referenceIntegrity?.integrityRate).toBe(1);
    expect(result.referenceIntegrity?.f1).toBe(1);
    expect(result.consolidation?.f1).toBe(1);
    expect(result.singleFeedbackRetention?.recall).toBe(1);
    expect(result.minorityRetention?.recall).toBe(1);
  });

  it('reports evidence that does not exist in the original source', () => {
    const invalid = predictions.map((row) => ({ ...row, evidence: row.feedback_id === 'F-2'
      ? [{ quote: 'Layanan sempurna', start_char: 0, end_char: 12 }]
      : row.evidence }));
    const result = evaluateStudentFeedbackIntelligencePipeline(gold, invalid);
    expect(result.evidence.validity.invalid).toBe(1);
    expect(result.evidence.validity.validRate).toBeLessThan(1);
    expect(result.evidence.exactMatch?.recall).toBeLessThan(1);
  });

  it('reports unknown feedback references and mismatched finding links', () => {
    const invalid = predictions.map((row) => ({
      ...row,
      reference_feedback_ids: row.feedback_id === 'F-2' ? ['F-1', 'F-999'] : row.reference_feedback_ids,
    }));
    const result = evaluateStudentFeedbackIntelligencePipeline(gold, invalid);
    expect(result.referenceIntegrity?.invalidReferences).toBe(1);
    expect(result.referenceIntegrity?.integrityRate).toBeLessThan(1);
    expect(result.referenceIntegrity?.f1).toBeLessThan(1);
  });

  it('detects split/merge differences in consolidation assignments', () => {
    const split = predictions.map((row) => ({
      ...row,
      finding_group_id: row.feedback_id === 'F-2' ? 'P-OTHER' : row.finding_group_id,
    }));
    const result = evaluateStudentFeedbackIntelligencePipeline(gold, split);
    expect(result.consolidation?.f1).toBeLessThan(1);
  });

  it('supports predictions belonging to multiple finding groups', () => {
    const multiGroupPredictions = predictions.map((row) => ({
      ...row,
      finding_group_ids: row.feedback_id === 'F-1' ? ['P-SPEED', 'P-STAFF'] :
        row.feedback_id === 'F-2' ? ['P-SPEED'] : ['P-STAFF'],
      finding_group_id: undefined,
    }));
    const result = evaluateStudentFeedbackIntelligencePipeline(gold, multiGroupPredictions);
    expect(result.consolidation).toBeNull();
  });

  it('rejects missing or extra prediction IDs rather than evaluating misaligned rows', () => {
    expect(() => evaluateStudentFeedbackIntelligencePipeline(gold, predictions.slice(1))).toThrow(/exactly match gold IDs/);
    expect(() => evaluateStudentFeedbackIntelligencePipeline(gold, [...predictions, predictions[0]]))
      .toThrow(/unique/);
  });

  it('scores annotated follow-up diagnostic dimensions and relationship types', () => {
    const followUpGold: PipelineEvaluationRow[] = [{
      feedback_id: 'FU-1',
      text: 'Portal masih tidak dapat dibuka sejak kemarin.',
      sentiment: null,
      aspects: [],
      diagnostic_findings: {
        condition: { status: 'stated', value: 'Portal masih tidak dapat dibuka', evidence_quote: 'Portal masih tidak dapat dibuka' },
        frequency: { status: 'not_stated' },
      },
      finding_relationship: { type: 'confirmed', evidence_quote: 'Portal masih tidak dapat dibuka' },
    }, {
      feedback_id: 'FU-2',
      text: 'Masalah sudah diperbaiki.',
      sentiment: null,
      aspects: [],
      diagnostic_findings: {
        condition: { status: 'not_stated' },
        resolution_status: { status: 'stated', value: 'Masalah sudah diperbaiki', evidence_quote: 'Masalah sudah diperbaiki' },
      },
      finding_relationship: { type: 'resolved', evidence_quote: 'Masalah sudah diperbaiki' },
    }];
    const followUpPredictions: PipelineEvaluationRow[] = [{
      ...followUpGold[0],
      diagnostic_findings: {
        condition: { status: 'stated', value: 'Portal masih tidak dapat dibuka', evidence_quote: 'Portal masih tidak dapat dibuka' },
        frequency: { status: 'stated', value: 'Setiap hari', evidence_quote: 'Portal masih tidak dapat dibuka' },
      },
      finding_relationship: { type: 'confirmed', evidence_quote: 'Portal masih tidak dapat dibuka' },
    }, {
      ...followUpGold[1],
      diagnostic_findings: {
        condition: { status: 'not_stated' },
        resolution_status: { status: 'stated', value: 'Masalah sudah diperbaiki', evidence_quote: 'Masalah sudah diperbaiki' },
      },
      finding_relationship: { type: 'not_confirmed' },
    }];
    const result = evaluateStudentFeedbackIntelligencePipeline(followUpGold, followUpPredictions);
    expect(result.sentiment).toBeNull();
    expect(result.followUp?.diagnosticDimensions.condition).toMatchObject({
      annotatedRecords: 2, status: { accuracy: 1 },
      statedValueExactMatch: { exactMatchRate: 1 },
      evidenceQuoteExactMatch: { exactMatchRate: 1 },
    });
    expect(result.followUp?.diagnosticDimensions.frequency).toMatchObject({
      annotatedRecords: 1, status: { accuracy: 0 },
    });
    expect(result.followUp?.findingRelationship).toMatchObject({
      annotatedRecords: 2, type: { accuracy: 0.5 },
    });
  });

  it('counts missing follow-up predictions as errors and omits unannotated dimensions', () => {
    const followUpGold: PipelineEvaluationRow[] = [{
      feedback_id: 'FU-1', text: 'Antrean masih panjang.', sentiment: null, aspects: [],
      diagnostic_findings: { condition: { status: 'stated', value: 'Antrean masih panjang', evidence_quote: 'Antrean masih panjang' } },
    }];
    const result = evaluateStudentFeedbackIntelligencePipeline(followUpGold, [{
      feedback_id: 'FU-1', text: followUpGold[0].text, sentiment: null, aspects: [],
    }]);
    expect(result.followUp?.diagnosticDimensions.condition).toMatchObject({
      status: { accuracy: 0 }, statedValueExactMatch: { exactMatchRate: 0 },
      evidenceQuoteExactMatch: { exactMatchRate: 0 },
    });
    expect(result.followUp?.diagnosticDimensions.frequency).toBeUndefined();
    expect(result.followUp?.findingRelationship).toBeNull();
  });

  it('omits reason and consolidation metrics when the gold file has no such annotations', () => {
    const rows = gold.map(({ reason_categories, finding_group_id, ...row }) => row);
    const preds = predictions.map(({ reason_categories, finding_group_id, ...row }) => row);
    const result = evaluateStudentFeedbackIntelligencePipeline(rows, preds);
    expect(result.reasons).toBeNull();
    expect(result.consolidation).toBeNull();
  });
});
