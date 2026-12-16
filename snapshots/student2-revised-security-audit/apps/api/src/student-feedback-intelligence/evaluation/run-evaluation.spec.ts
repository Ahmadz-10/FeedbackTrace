import { describe, expect, it } from 'vitest';
import { evaluateStudentFeedbackIntelligenceBaselines, type LabeledFeedback } from './run-evaluation.js';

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
    expect(result.sentiment.labels).toEqual(['mixed', 'negative', 'neutral', 'positive']);
    expect(result.keywordAspect.perAspect).toHaveLength(10);
    expect(result.keywordAspect.exactMatchRate).toBeGreaterThanOrEqual(0);
    expect(result.keywordAspect.exactMatchRate).toBeLessThanOrEqual(1);
  });

  it('rejects overlapping train and test sample IDs', () => {
    expect(() => evaluateStudentFeedbackIntelligenceBaselines(training, [training[0]])).toThrow(/same feedback_id/);
  });

  it('rejects taxonomy labels outside the project contract', () => {
    const invalid = [{ ...test[0], aspects: ['unregistered_service'] }];
    expect(() => evaluateStudentFeedbackIntelligenceBaselines(training, invalid)).toThrow(/Unknown aspect/);
  });
});
