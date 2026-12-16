import type { ConsolidatedMentionGroup } from './finding-aggregator.js';

export function buildFindingTitle(
  group: Pick<ConsolidatedMentionGroup, 'aspectCode' | 'proposedAspectLabel' | 'reasonCategory'>,
  taxonomyAspectName?: string,
): string {
  const aspectLabel = group.proposedAspectLabel?.trim() || taxonomyAspectName || group.aspectCode;
  return aspectLabel + ': ' + group.reasonCategory.replaceAll('_', ' ');
}

/**
 * Finding summaries are grounded in verified source excerpts. Model-written
 * reason descriptions are not treated as evidence and are not copied here.
 */
export function buildFindingSummary(
  group: Pick<ConsolidatedMentionGroup, 'reasonCategory' | 'items'>,
): string {
  const excerpts = [...new Set(group.items.flatMap((item) =>
    item.mention.evidence
      .filter((evidence) => evidence.status === 'valid')
      .map((evidence) => evidence.quote.trim())
      .filter(Boolean),
  ))].slice(0, 3);

  if (excerpts.length) {
    return 'Supporting feedback: ' + excerpts.map((quote) => '“' + quote + '”').join(' | ');
  }
  return 'Feedback was categorized as ' + group.reasonCategory.replaceAll('_', ' ') + '.';
}
