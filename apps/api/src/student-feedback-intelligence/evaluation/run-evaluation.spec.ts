import { describe, expect, it } from 'vitest';
import { evaluateStudentFeedbackIntelligenceBaselines, validateFollowUpGoldAnnotations, type LabeledFeedback } from './run-evaluation.js';

describe('Student 2 repeatable baseline evaluation', () => {
  const training: LabeledFeedback[] = [
    { feedback_id: 'TR-1', text: 'Layanan cepat dan petugas ramah', sentiment: 'positive', aspects: ['service_speed', 'staff_professionalism'] },
    { feedback_id: 'TR-2', text: 'Antrean sangat lama', sentiment: 'negative', aspects: ['service_speed'] },
    { feedback_id: 'TR-3', text: 'Portal akademik sering error', sentiment: 'negative', aspects: ['digital_service_usability'] },
    { feedback_id: 'TR-4', text: 'Petugas membantu dengan baik', sentiment: 'positive', aspects: ['staff_professionalism'] },
  ];
  const test: LabeledFeedback[] = [
    { feedback_id: 'TE-1', text: 'Antrean layanan lama', sentiment: 'negative', aspects: ['service_speed'] },
    { feedback_id: 'TE-2', text: 'Petugas sangat ramah', sentiment: 'positive', aspects: ['staff_professionalism'] },
  ];

  it('returns sentiment and aspect metrics with dataset counts', () => {
    const result = evaluateStudentFeedbackIntelligenceBaselines(training, test);
    expect(result.trainingRecords).toBe(4);
    expect(result.testRecords).toBe(2);
    expect(result.sentiment).not.toBeNull();
    expect(result.sentiment?.labels).toEqual(['mixed', 'negative', 'neutral', 'positive']);
    expect(result.keywordAspect.perAspect).toHaveLength(10);
    expect(result.keywordAspect.exactMatchRate).toBeGreaterThanOrEqual(0);
    expect(result.keywordAspect.exactMatchRate).toBeLessThanOrEqual(1);
  });

  it('omits baseline sentiment metrics for diagnostic-only gold rows without sentiment labels', () => {
    const diagnosticOnlyTest: LabeledFeedback[] = [{
      feedback_id: 'FU-1',
      text: 'Portal masih tidak dapat dibuka.',
      sentiment: null,
      aspects: [],
      diagnostic_findings: {
        condition: { status: 'stated', value: 'Portal masih tidak dapat dibuka', evidence_quote: 'Portal masih tidak dapat dibuka' },
      },
    }];
    const result = evaluateStudentFeedbackIntelligenceBaselines(training, diagnosticOnlyTest);
    expect(result.testRecords).toBe(1);
    expect(result.sentiment).toBeNull();
    expect(result.keywordAspect.perAspect).toHaveLength(10);
  });

  it('rejects overlapping train and test sample IDs', () => {
    expect(() => evaluateStudentFeedbackIntelligenceBaselines(training, [training[0]])).toThrow(/same feedback_id/);
  });

  it('requires evidence-backed and internally consistent follow-up gold annotations', () => {
    expect(() => validateFollowUpGoldAnnotations([{
      feedback_id: 'FU-1', text: 'Portal masih gagal.', sentiment: null, aspects: [],
      diagnostic_findings: { condition: { status: 'stated', value: 'Portal masih gagal.' } },
    }])).toThrow(/missing its value or exact evidence_quote/);

    expect(() => validateFollowUpGoldAnnotations([{
      feedback_id: 'FU-2', text: 'Belum tahu.', sentiment: null, aspects: [],
      diagnostic_findings: { frequency: { status: 'not_stated', value: 'Every day' } },
    }])).toThrow(/not_stated but contains/);

    expect(() => validateFollowUpGoldAnnotations([{
      feedback_id: 'FU-3', text: 'Portal telah pulih.', sentiment: null, aspects: [],
      finding_relationship: { type: 'resolved' },
    }])).toThrow(/requires an exact evidence_quote/);

    expect(() => validateFollowUpGoldAnnotations([{
      feedback_id: 'FU-4', text: 'Tidak cukup informasi.', sentiment: null, aspects: [],
      diagnostic_findings: { frequency: { status: 'not_stated' } },
      finding_relationship: { type: 'not_confirmed' },
    }])).not.toThrow();
  });

  it('rejects taxonomy labels outside the project contract', () => {
    const invalid = [{ ...test[0], aspects: ['unregistered_service'] }];
    expect(() => evaluateStudentFeedbackIntelligenceBaselines(training, invalid)).toThrow(/Unknown aspect/);
  });
});
