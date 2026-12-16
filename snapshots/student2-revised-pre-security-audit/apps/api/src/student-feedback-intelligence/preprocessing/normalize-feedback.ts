/**
 * Produces a normalized analysis/search copy. Never use this value for evidence
 * validation: evidence offsets and quotations always refer to the untouched
 * FeedbackRecord.commentText field.
 */
export function normalizeFeedbackText(source: string): string {
  return source
    .normalize('NFC')
    .replace(/\uFEFF/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/gu, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
