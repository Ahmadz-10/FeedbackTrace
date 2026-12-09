import { evidenceMetrics, type EvidenceMetricInput } from './metrics.js';

/**
 * Compares model-proposed quotes before and after deterministic source/offset validation.
 * This measures the effect of the validator on the supplied proposal set; it does not
 * estimate end-to-end LLM quality or prove that a valid quote supports the assigned aspect.
 */
export function compareEvidenceValidation(items: EvidenceMetricInput[]) {
  const validation = evidenceMetrics(items);
  const invalidReduction = items.length
    ? validation.invalid / items.length
    : 0;
  return {
    withoutValidation: { accepted: items.length, rejected: 0 },
    withValidation: { accepted: validation.valid, rejected: validation.invalid },
    invalidReduction,
    validRate: validation.validRate,
    invalidReasons: validation.invalidReasons,
  };
}
