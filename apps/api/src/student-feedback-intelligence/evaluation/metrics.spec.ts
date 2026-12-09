import { describe, expect, it } from 'vitest';
import { classificationMetrics, evidenceMetrics } from './metrics.js';
import { keywordAspectBaseline } from './keyword-aspect-baseline.js';
import { TfidfLogisticRegression } from './tfidf-sentiment-baseline.js';
import { multiLabelMetrics } from './multi-label-metrics.js';
import { compareEvidenceValidation } from './ablation.js';
import { pairwiseConsolidationMetrics, retentionMetrics } from './consolidation-eval.js';
import { summarizeErrors } from './error-analysis.js';

describe('Student 2 evaluation', () => {
  it('calculates accuracy, macro metrics, micro metrics and confusion matrix', () => {
    const result = classificationMetrics(['positive', 'negative', 'negative'], ['positive', 'positive', 'negative']);
    expect(result.accuracy).toBeCloseTo(2 / 3);
    expect(result.confusionMatrix).toEqual([[1, 1], [0, 1]]);
    expect(result.microF1).toBeCloseTo(2 / 3);
    expect(result.perClass.find((item) => item.label === 'negative')?.support).toBe(2);
  });

  it('includes explicitly declared classes with zero support', () => {
    const result = classificationMetrics(['positive', 'negative'], ['positive', 'positive'], ['positive', 'negative', 'neutral']);
    expect(result.labels).toEqual(['negative', 'neutral', 'positive']);
    expect(result.perClass.find((item) => item.label === 'neutral')).toMatchObject({ support: 0, precision: 0, recall: 0, f1: 0 });
    expect(result.macroF1).toBeLessThan(result.accuracy);
  });

  it('rejects empty or mismatched labels', () => {
    expect(() => classificationMetrics([], [])).toThrow(/non-zero/);
    expect(() => classificationMetrics(['positive'], [''])).toThrow(/non-empty/);
  });

  it('validates evidence substrings and source offsets', () => {
    const result = evidenceMetrics([
      { quote: 'Antrean lama', source: 'Antrean lama sekali', startChar: 0, endChar: 12 },
      { quote: 'portal cepat', source: 'Portal error' },
      { quote: 'Antrean lama', source: 'Antrean lama sekali', startChar: 1, endChar: 13 },
      { quote: '', source: 'source' },
    ]);
    expect(result.valid).toBe(1);
    expect(result.invalid).toBe(3);
    expect(result.invalidReasons).toEqual({ emptyQuote: 1, quoteNotFound: 1, invalidOffset: 1 });
  });

  it('evaluates aspect/reason extraction as multi-label predictions', () => {
    const result = multiLabelMetrics(
      [['service_speed', 'staff_professionalism'], ['service_speed']],
      [['service_speed'], ['service_speed', 'digital_service_usability']],
      ['service_speed', 'staff_professionalism', 'digital_service_usability'],
    );
    expect(result.exactMatchRate).toBe(0);
    expect(result.microPrecision).toBeCloseTo(2 / 3);
    expect(result.microRecall).toBeCloseTo(2 / 3);
    expect(result.perLabel.find((item) => item.label === 'service_speed')).toMatchObject({ support: 2, predicted: 2, f1: 1 });
  });

  it('compares evidence acceptance with and without the deterministic validator', () => {
    const result = compareEvidenceValidation([
      { quote: 'antrean lama', source: 'antrean lama di loket', startChar: 0, endChar: 12 },
      { quote: 'portal bagus', source: 'portal sering error' },
      { quote: '', source: 'teks sumber' },
    ]);
    expect(result.withoutValidation).toEqual({ accepted: 3, rejected: 0 });
    expect(result.withValidation).toEqual({ accepted: 1, rejected: 2 });
    expect(result.invalidReduction).toBeCloseTo(2 / 3);
  });

  it('measures pairwise grouping, singleton and minority retention', () => {
    const groups = pairwiseConsolidationMetrics(
      [['F-1', 'F-2'], ['F-3']],
      [['F-1', 'F-2'], ['F-3']],
    );
    expect(groups.f1).toBe(1);
    expect(retentionMetrics(['F-3', 'F-4'], ['F-3'])).toMatchObject({
      expected: 2, retained: 1, overlap: 1, recall: 0.5,
    });
  });

  it('summarizes errors by category and affected feedback record', () => {
    const result = summarizeErrors([
      { feedbackId: 'F-1', category: 'evidence_error', expected: 'exact quote', predicted: 'invented quote' },
      { feedbackId: 'F-1', category: 'sentiment_error', expected: 'negative', predicted: 'positive' },
      { feedbackId: 'F-2', category: 'minority_drop', expected: 'F-2 retained', predicted: 'missing' },
    ]);
    expect(result.total).toBe(3);
    expect(result.affectedFeedback).toBe(2);
    expect(result.byCategory).toMatchObject({ evidence_error: 1, sentiment_error: 1, minority_drop: 1 });
  });

  it('runs keyword aspect baseline', () => {
    expect(keywordAspectBaseline('Portal akademik sering error')).toContain('digital_service_usability');
  });

  it('fits and predicts a small sentiment baseline', () => {
    const model = new TfidfLogisticRegression().fit(
      ['layanan cepat dan ramah', 'antrean terlalu lama', 'aplikasi sering error', 'petugas membantu'],
      ['positive', 'negative', 'negative', 'positive'], 80,
    );
    expect(['positive', 'negative']).toContain(model.predict('antrean lama'));
    expect(model.predictProba('portal sangat lambat').reduce((sum, item) => sum + item.probability, 0)).toBeCloseTo(1);
  });

  it('rejects invalid training data and an empty vocabulary', () => {
    expect(() => new TfidfLogisticRegression().fit(['one'], [])).toThrow();
    expect(() => new TfidfLogisticRegression().fit(['!!!'], ['negative'])).toThrow(/vocabulary/);
  });
});
