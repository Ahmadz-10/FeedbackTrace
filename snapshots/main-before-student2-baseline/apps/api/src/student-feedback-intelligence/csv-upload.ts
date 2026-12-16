export const STUDENT_FEEDBACK_INTELLIGENCE_CSV_MAX_BYTES = 10 * 1024 * 1024;

const ACCEPTED_CSV_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'application/octet-stream',
]);

export function getCsvUploadError(originalname: string, mimetype: string): string | null {
  if (!/\.csv$/i.test(originalname)) {
    return 'Only .csv files are accepted.';
  }
  if (!ACCEPTED_CSV_MIME_TYPES.has(mimetype.toLowerCase())) {
    return 'The uploaded file must have a CSV MIME type.';
  }
  return null;
}
