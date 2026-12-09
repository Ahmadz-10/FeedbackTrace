import { describe, expect, it } from 'vitest';
import { getCsvUploadError, STUDENT_FEEDBACK_INTELLIGENCE_CSV_MAX_BYTES } from './csv-upload.js';

describe('Student 2 CSV upload metadata', () => {
  it('accepts a CSV extension and supported MIME type', () => {
    expect(getCsvUploadError('feedback.CSV', 'text/csv')).toBeNull();
    expect(getCsvUploadError('feedback.csv', 'application/octet-stream')).toBeNull();
  });

  it('rejects non-CSV extensions even when the MIME type claims CSV', () => {
    expect(getCsvUploadError('feedback.xlsx', 'text/csv')).toMatch(/Only \.csv/);
    expect(getCsvUploadError('feedback', 'text/csv')).toMatch(/Only \.csv/);
  });

  it('rejects unsupported MIME types for CSV-named files', () => {
    expect(getCsvUploadError('feedback.csv', 'application/pdf')).toMatch(/MIME type/);
  });

  it('sets the upload boundary to 10 MiB', () => {
    expect(STUDENT_FEEDBACK_INTELLIGENCE_CSV_MAX_BYTES).toBe(10 * 1024 * 1024);
  });
});
