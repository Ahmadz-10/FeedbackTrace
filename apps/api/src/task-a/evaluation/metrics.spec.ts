import { describe, expect, it } from 'vitest';
import { classificationMetrics, evidenceMetrics } from './metrics.js';
import { keywordAspectBaseline } from './keyword-aspect-baseline.js';
import { TfidfLogisticRegression } from './tfidf-sentiment-baseline.js';

describe('Task A evaluation', () => {
  it('calculates accuracy, macro metrics, micro metrics and confusion matrix', () => {
    const result = classificationMetrics(['positive', 'negative', 'negative'], ['positive', 'positive', 'negative']);
    expect(result.accuracy).toBeCloseTo(2 / 3);
    expect(result.confusionMatrix).toEqual([[1, 1], [0, 1]]);
    expect(result.microF1).toBeCloseTo(2 / 3);
    expect(result.perClass.find((item) => item.label === 'negative')?.support).toBe(2);
  });

  it('includes explicitly declared classes with zero support', () => {
    const result = classificationMetrics(['positive', 'negative'], ['positive', 'positive'], ['positive', 'negative', 'neutral']);
    expect(result.labels).toEqual(['positive', 'negative', 'neutral']);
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
