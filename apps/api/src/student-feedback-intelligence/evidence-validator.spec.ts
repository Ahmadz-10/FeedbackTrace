import { describe, expect, it } from 'vitest';
import { validateEvidenceQuotes } from './evidence-validator.js';
import { validateFeedbackReferences } from './reference-validator.js';
import { withAnalysisRetry } from './retry-handler.js';

describe('evidence validation', () => {
  it('returns exact source offsets for valid quotes', () => {
    const source = 'Portal lambat. Petugas ramah.';
    expect(validateEvidenceQuotes(source, ['Petugas ramah.'])[0]).toMatchObject({
      startChar: 15, endChar: 29, status: 'valid',
    });
  });

  it('rejects fabricated, empty, and duplicate quotes', () => {
    const result = validateEvidenceQuotes('Antrean lama.', ['', 'Tidak ada.', 'Antrean lama.', 'Antrean lama.']);
    expect(result.map((item) => item.status)).toEqual(['invalid', 'invalid', 'valid', 'invalid']);
  });

  it('rejects a quote that exists only in the redacted model text', () => {
    const result = validateEvidenceQuotes('Email ████████████████ aman.', ['████████████████'], 'Email ████████████████ aman.');
    expect(result[0]).toMatchObject({ status: 'valid' });
    expect(validateEvidenceQuotes('Email aliif@example.edu aman.', ['████████████████'], 'Email ████████████████ aman.')[0])
      .toMatchObject({ status: 'invalid', reason: 'quote_crosses_redaction' });
  });
});

describe('feedback reference validation', () => {
  it('rejects missing records and mismatched feedback IDs', () => {
    expect(validateFeedbackReferences(
      [{ recordId: 1, feedbackId: 'F-1' }],
      [{ recordId: 1, feedbackId: 'F-1' }, { recordId: 1, feedbackId: 'F-2' }, { recordId: 2, feedbackId: 'F-2' }],
    ).map((item) => item.valid)).toEqual([true, false, false]);
  });
});

describe('bounded analysis retry', () => {
  it('retries transient failures and returns the successful result', async () => {
    let calls = 0;
    const result = await withAnalysisRetry(async () => {
      calls += 1;
      if (calls < 2) throw new Error('temporary');
      return 'ok';
    }, { attempts: 2, wait: async () => undefined });
    expect(result).toBe('ok');
    expect(calls).toBe(2);
  });

  it('does not retry when the error is classified as permanent', async () => {
    let calls = 0;
    await expect(withAnalysisRetry(async () => {
      calls += 1;
      throw new Error('invalid');
    }, { attempts: 3, shouldRetry: () => false, wait: async () => undefined })).rejects.toThrow('invalid');
    expect(calls).toBe(1);
  });
});
