/**
 * Conservative, length-preserving redaction before third-party inference.
 * Keeping offsets stable lets validated evidence point back to the original comment.
 */
const MASK = '█';

function maskSensitiveMatch(value: string): string {
  return value.replace(/[^\s]/g, MASK);
}

export function redactSensitiveText(source: string): string {
  let text = source;

  // Email addresses, including common campus and personal email domains.
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, maskSensitiveMatch);

  // Explicitly labelled names are redacted; this is heuristic, not full name detection.
  text = text.replace(/((?:nama(?:\s+lengkap)?|name)\s*[:#-]\s*)([\p{L}][\p{L}'-]*(?:\s+[\p{L}][\p{L}'-]*)?)/giu, (_match, label: string, name: string) => label + maskSensitiveMatch(name));

  // Explicit Indonesian student identifiers and national identity numbers.
  text = text.replace(/\b(?:nim|npm|nis|nisn|nik|student\s*id|nomor\s*induk\s*(?:mahasiswa|siswa))\s*[:#-]?\s*[A-Z0-9-]{5,}\b/gi, maskSensitiveMatch);
  text = text.replace(/(?<!\d)\d{16}(?!\d)/g, maskSensitiveMatch);

  // URLs can contain private query tokens, invitation codes, or user-specific paths.
  text = text.replace(/\bhttps?:\/\/[^\s<>"']+/gi, maskSensitiveMatch);

  // Indonesian mobile numbers (08... or +62 8...) with common separators.
  text = text.replace(/(?<!\w)(?:\+?62|0)8(?:[\s().-]*\d){8,12}(?!\w)/g, maskSensitiveMatch);

  return text;
}

/** Returns true when the outgoing text was changed by the privacy filter. */
export function containsRedactedSensitiveText(source: string): boolean {
  return redactSensitiveText(source) !== source;
}
