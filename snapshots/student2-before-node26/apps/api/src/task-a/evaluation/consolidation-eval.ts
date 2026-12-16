function pairKey(left: string, right: string): string {
  return JSON.stringify([left, right].sort());
}

export function pairwiseConsolidationMetrics(expectedGroups: string[][], predictedGroups: string[][]) {
  const pairs = (groups: string[][]) => {
    const set = new Set<string>();
    for (const group of groups) {
      const unique = [...new Set(group)];
      for (let i = 0; i < unique.length; i++) {
        for (let j = i + 1; j < unique.length; j++) set.add(pairKey(unique[i], unique[j]));
      }
    }
    return set;
  };
  const expected = pairs(expectedGroups);
  const predicted = pairs(predictedGroups);
  const tp = [...predicted].filter((pair) => expected.has(pair)).length;
  const fp = predicted.size - tp;
  const fn = expected.size - tp;
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  return {
    precision,
    recall,
    f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0,
    tp, fp, fn,
    expectedPairs: expected.size,
    predictedPairs: predicted.size,
  };
}

/** Set-retention metrics for singleton findings and explicitly labelled dissenting feedback. */
export function retentionMetrics(expectedIds: string[], retainedIds: string[]) {
  const expected = new Set(expectedIds);
  const retained = new Set(retainedIds);
  const overlap = [...retained].filter((id) => expected.has(id)).length;
  const precision = retained.size ? overlap / retained.size : 0;
  const recall = expected.size ? overlap / expected.size : 0;
  return {
    expected: expected.size,
    retained: retained.size,
    overlap,
    precision,
    recall,
    f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0,
  };
}
