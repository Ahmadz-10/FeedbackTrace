export interface PerClassMetrics {
  label: string;
  support: number;
  predicted: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface ClassificationMetrics {
  accuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  microPrecision: number;
  microRecall: number;
  microF1: number;
  labels: string[];
  confusionMatrix: number[][];
  perClass: PerClassMetrics[];
}

export function classificationMetrics(
  expected: string[],
  predicted: string[],
  declaredLabels: string[] = [],
): ClassificationMetrics {
  if (!expected.length || expected.length !== predicted.length) {
    throw new Error('Expected and predicted must have equal non-zero lengths.');
  }
  if ([...expected, ...predicted, ...declaredLabels].some((label) => typeof label !== 'string' || !label.trim())) {
    throw new Error('Classification labels must be non-empty strings.');
  }

  const labels = [...new Set([...declaredLabels, ...expected, ...predicted])].sort();
  const labelIndex = new Map(labels.map((label, index) => [label, index]));
  const matrix = labels.map(() => labels.map(() => 0));
  expected.forEach((label, index) => matrix[labelIndex.get(label)!][labelIndex.get(predicted[index])!]++);

  const perClass = labels.map((label, index): PerClassMetrics => {
    const truePositive = matrix[index][index];
    const support = matrix[index].reduce((sum, count) => sum + count, 0);
    const predictedCount = matrix.reduce((sum, row) => sum + row[index], 0);
    const falsePositive = predictedCount - truePositive;
    const falseNegative = support - truePositive;
    const precision = truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : 0;
    const recall = truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : 0;
    return {
      label, support, predicted: predictedCount, precision, recall,
      f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0,
    };
  });

  const correct = matrix.reduce((sum, row, index) => sum + row[index], 0);
  const totalTruePositive = perClass.reduce((sum, item) => sum + matrix[labelIndex.get(item.label)!][labelIndex.get(item.label)!], 0);
  const totalFalsePositive = perClass.reduce((sum, item) => sum + item.predicted - matrix[labelIndex.get(item.label)!][labelIndex.get(item.label)!], 0);
  const totalFalseNegative = perClass.reduce((sum, item) => sum + item.support - matrix[labelIndex.get(item.label)!][labelIndex.get(item.label)!], 0);
  const microPrecision = totalTruePositive + totalFalsePositive ? totalTruePositive / (totalTruePositive + totalFalsePositive) : 0;
  const microRecall = totalTruePositive + totalFalseNegative ? totalTruePositive / (totalTruePositive + totalFalseNegative) : 0;

  return {
    accuracy: correct / expected.length,
    macroPrecision: perClass.reduce((sum, item) => sum + item.precision, 0) / perClass.length,
    macroRecall: perClass.reduce((sum, item) => sum + item.recall, 0) / perClass.length,
    macroF1: perClass.reduce((sum, item) => sum + item.f1, 0) / perClass.length,
    microPrecision, microRecall,
    microF1: microPrecision + microRecall ? 2 * microPrecision * microRecall / (microPrecision + microRecall) : 0,
    labels, confusionMatrix: matrix, perClass,
  };
}

export interface EvidenceMetricInput {
  quote: string;
  source: string;
  startChar?: number | null;
  endChar?: number | null;
}

export function evidenceMetrics(items: EvidenceMetricInput[]) {
  let emptyQuote = 0;
  let quoteNotFound = 0;
  let invalidOffset = 0;

  const valid = items.filter((item) => {
    if (!item.quote.trim()) {
      emptyQuote++;
      return false;
    }

    const hasStart = item.startChar !== undefined && item.startChar !== null;
    const hasEnd = item.endChar !== undefined && item.endChar !== null;
    if (!hasStart && !hasEnd) {
      if (item.source.includes(item.quote)) return true;
      quoteNotFound++;
      return false;
    }
    if (!hasStart || !hasEnd || !Number.isInteger(item.startChar) || !Number.isInteger(item.endChar)
      || item.startChar! < 0 || item.endChar! <= item.startChar!
      || item.source.slice(item.startChar!, item.endChar!) !== item.quote) {
      invalidOffset++;
      return false;
    }
    return true;
  }).length;

  return {
    total: items.length,
    valid,
    invalid: items.length - valid,
    validRate: items.length ? valid / items.length : 0,
    invalidReasons: { emptyQuote, quoteNotFound, invalidOffset },
  };
}
