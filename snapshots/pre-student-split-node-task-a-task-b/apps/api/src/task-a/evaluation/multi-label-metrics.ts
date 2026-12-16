export interface MultiLabelMetrics {
  labels: string[];
  microPrecision: number;
  microRecall: number;
  microF1: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  exactMatchRate: number;
  perLabel: Array<{ label: string; support: number; predicted: number; precision: number; recall: number; f1: number }>;
}

/** Metrics for multi-label extraction (an individual comment may have several labels). */
export function multiLabelMetrics(expected: string[][], predicted: string[][], declaredLabels: string[] = []): MultiLabelMetrics {
  if (!expected.length || expected.length !== predicted.length) {
    throw new Error('Expected and predicted label rows must have equal non-zero lengths.');
  }
  const labels = [...new Set([...declaredLabels, ...expected.flat(), ...predicted.flat()])].sort();
  if ([...expected.flat(), ...predicted.flat()].some((label) => !label.trim())) {
    throw new Error('Multi-label values cannot be empty.');
  }

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let exact = 0;
  const perLabel = labels.map((label) => {
    let expectedCount = 0;
    let predictedCount = 0;
    let truePositive = 0;
    expected.forEach((row, index) => {
      const expectedSet = new Set(row);
      const predictedSet = new Set(predicted[index]);
      if (expectedSet.has(label)) expectedCount += 1;
      if (predictedSet.has(label)) predictedCount += 1;
      if (expectedSet.has(label) && predictedSet.has(label)) truePositive += 1;
    });
    const falsePositive = predictedCount - truePositive;
    const falseNegative = expectedCount - truePositive;
    tp += truePositive;
    fp += falsePositive;
    fn += falseNegative;
    const precision = truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : 0;
    const recall = truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : 0;
    return {
      label, support: expectedCount, predicted: predictedCount, precision, recall,
      f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0,
    };
  });

  expected.forEach((row, index) => {
    if (JSON.stringify([...new Set(row)].sort()) === JSON.stringify([...new Set(predicted[index])].sort())) exact += 1;
  });
  const microPrecision = tp + fp ? tp / (tp + fp) : 0;
  const microRecall = tp + fn ? tp / (tp + fn) : 0;
  return {
    labels,
    microPrecision,
    microRecall,
    microF1: microPrecision + microRecall ? 2 * microPrecision * microRecall / (microPrecision + microRecall) : 0,
    macroPrecision: perLabel.reduce((sum, row) => sum + row.precision, 0) / (perLabel.length || 1),
    macroRecall: perLabel.reduce((sum, row) => sum + row.recall, 0) / (perLabel.length || 1),
    macroF1: perLabel.reduce((sum, row) => sum + row.f1, 0) / (perLabel.length || 1),
    exactMatchRate: exact / expected.length,
    perLabel,
  };
}
