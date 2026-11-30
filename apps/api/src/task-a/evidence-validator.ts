export type EvidenceStatus = 'valid' | 'invalid';

export interface EvidenceValidation {
  quote: string;
  startChar: number | null;
  endChar: number | null;
  status: EvidenceStatus;
  reason?: 'empty_quote' | 'quote_not_found' | 'quote_crosses_redaction';
}

const MASK = '█';

/**
 * Validates model-proposed evidence against the original, unmodified feedback.
 * Character offsets are JavaScript UTF-16 offsets, matching String#indexOf.
 * A quote is rejected if it overlaps a redacted span in the outbound model text.
 */
export function validateEvidenceQuotes(
  sourceText: string,
  quotes: readonly string[],
  outboundText = sourceText,
): EvidenceValidation[] {
  const seen = new Set<string>();
  return quotes.map((quote) => {
    if (!quote.trim()) {
      return { quote, startChar: null, endChar: null, status: 'invalid', reason: 'empty_quote' };
    }
    if (seen.has(quote)) {
      return { quote, startChar: null, endChar: null, status: 'invalid', reason: 'quote_not_found' };
    }
    seen.add(quote);

    const outboundStart = outboundText.indexOf(quote);
    if (outboundStart < 0) {
      return { quote, startChar: null, endChar: null, status: 'invalid', reason: 'quote_not_found' };
    }
    const startChar = sourceText.indexOf(quote);
    if (startChar < 0) {
      return { quote, startChar: null, endChar: null, status: 'invalid', reason: 'quote_crosses_redaction' };
    }
    const endChar = startChar + quote.length;
    if (sourceText.slice(startChar, endChar) !== quote) {
      return { quote, startChar: null, endChar: null, status: 'invalid', reason: 'quote_not_found' };
    }
    // A model quote containing a mask may be valid only when the same masked
    // characters are literally present in the stored source. It never reveals PII.
    if (quote.includes(MASK) && !sourceText.slice(startChar, endChar).includes(MASK)) {
      return { quote, startChar: null, endChar: null, status: 'invalid', reason: 'quote_crosses_redaction' };
    }
    return { quote, startChar, endChar, status: 'valid' };
  });
}
