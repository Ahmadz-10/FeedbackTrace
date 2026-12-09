import { describe, expect, it } from 'vitest';
import { normalizeFeedbackText } from './normalize-feedback.js';

describe('Student 2 feedback preprocessing', () => {
  it('normalizes horizontal spacing and line endings', () => {
    expect(normalizeFeedbackText('  antrean   lama  \r\n  petugas ramah  '))
      .toBe('antrean lama\npetugas ramah');
  });

  it('removes a BOM and normalizes canonically equivalent Unicode', () => {
    expect(normalizeFeedbackText('\uFEFFCafe\u0301')).toBe('Café');
  });

  it('does not mutate the source string', () => {
    const source = '  komentar   asli  ';
    const normalized = normalizeFeedbackText(source);
    expect(normalized).toBe('komentar asli');
    expect(source).toBe('  komentar   asli  ');
  });

  it('does not invent content for whitespace-only comments', () => {
    expect(normalizeFeedbackText(' \r\n   ')).toBe('');
  });
});
